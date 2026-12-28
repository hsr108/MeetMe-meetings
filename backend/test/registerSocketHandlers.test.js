import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoomStore } from "../src/socket/roomStore.js";
import { createGuessLimiter } from "../src/utils/guessLimiter.js";
import { registerSocketHandlers } from "../src/socket/registerSocketHandlers.js";

const ACCESS = { password: "test-room", create: true };

// Minimal fakes: io.to(target).emit records [targets, event, ...args].
const createFakeServer = (recorder, limitGuesses) => {
  const sent = [];
  const live = new Set(); // ids of connected sockets
  const io = {
    in: (ids) => ({
      fetchSockets: async () => ids.filter((id) => live.has(id)).map((id) => ({ id })),
    }),
    to: (target) => ({
      emit: (event, ...args) => sent.push([[].concat(target), event, ...args]),
    }),
  };
  const connect = (store, id) => {
    const handlers = {};
    live.add(id);
    const socket = {
      id,
      on: (event, handler) => (handlers[event] = handler),
      emit: (event, ...args) => sent.push([[id], event, ...args]),
    };
    registerSocketHandlers(io, socket, store, recorder, limitGuesses);
    return handlers;
  };
  const crash = (id) => live.delete(id);
  return { sent, connect, crash };
};

test("join-call announces the joiner with everyone's display name", async () => {
  const { sent, connect } = createFakeServer();
  const store = createRoomStore();
  await connect(store, "a")["join-call"]("room", "Ann", ACCESS);
  await connect(store, "b")["join-call"]("room", "  Bob ", ACCESS);
  assert.deepEqual(sent.at(-1), [
    ["a", "b"],
    "user-joined",
    "b",
    ["a", "b"],
    { a: "Ann", b: "Bob" },
  ]);
});

test("the recorder sees each join and the end of the call", async () => {
  const events = [];
  const recorder = {
    onParticipantJoined: (info) => events.push(["joined", info.name, info.username]),
    onSessionEnded: (sessionId) => events.push(["ended", typeof sessionId]),
  };
  const { connect } = createFakeServer(recorder);
  const store = createRoomStore();
  const a = connect(store, "a");
  await a["join-call"]("room", "Ann", ACCESS);
  const b = connect(store, "b");
  await b["join-call"]("room", undefined, ACCESS);
  await b.disconnect();
  await a.disconnect();
  assert.deepEqual(events, [
    ["joined", "Ann", null],
    ["joined", "Guest", null],
    ["ended", "string"],
  ]);
});

test("signal is relayed only within the same room", async () => {
  const { sent, connect } = createFakeServer();
  const store = createRoomStore();
  const a = connect(store, "a");
  await connect(store, "b")["join-call"]("room", undefined, ACCESS);
  await connect(store, "c")["join-call"]("other", undefined, ACCESS);
  await a["join-call"]("room", undefined, ACCESS);
  sent.length = 0;

  await a.signal("b", '{"sdp":{}}');
  await a.signal("c", '{"sdp":{}}');
  assert.deepEqual(sent, [[["b"], "signal", "a", '{"sdp":{}}']]);
});

test("chat-message is broadcast once to the room and replayed to late joiners", async () => {
  const { sent, connect } = createFakeServer();
  const store = createRoomStore();
  const a = connect(store, "a");
  await a["join-call"]("room", undefined, ACCESS);
  await a["chat-message"]("hello", "Ann");
  assert.deepEqual(sent.at(-1), [["a"], "chat-message", "hello", "Ann", "a"]);

  await connect(store, "b")["join-call"]("room", undefined, ACCESS);
  assert.deepEqual(sent.at(-1), [["b"], "chat-message", "hello", "Ann", "a"]);
});

test("invalid chat messages and non-members are ignored", async () => {
  const { sent, connect } = createFakeServer();
  const store = createRoomStore();
  const a = connect(store, "a");
  await a["chat-message"]("not in a room", "Ann");
  await a["join-call"]("room", undefined, ACCESS);
  sent.length = 0;
  await a["chat-message"]("   ", "Ann");
  await a["chat-message"]({ evil: true }, "Ann");
  assert.equal(sent.length, 0);
});

test("a fifth person is told the room is full and can join once someone leaves", async () => {
  const recorded = []; // names written to history
  const { sent, connect } = createFakeServer({
    onParticipantJoined: ({ name }) => recorded.push(name),
    onSessionEnded: () => {},
  });
  const store = createRoomStore();
  const [a] = await Promise.all(
    ["a", "b", "c", "d"].map(async (id) => {
      const handlers = connect(store, id);
      await handlers["join-call"]("room", undefined, ACCESS);
      return handlers;
    })
  );
  const e = connect(store, "e");
  sent.length = 0;
  await e["join-call"]("room", "Eve", ACCESS);
  assert.deepEqual(sent, [[["e"], "room-full"]]);
  assert.ok(!recorded.includes("Eve"));

  await a.disconnect();
  await e["join-call"]("room", "Eve", ACCESS);
  assert.deepEqual(store.getMembers("room").toSorted(), ["b", "c", "d", "e"]);
  assert.ok(recorded.includes("Eve"));
});

test("disconnect notifies remaining members", async () => {
  const { sent, connect } = createFakeServer();
  const store = createRoomStore();
  await connect(store, "a")["join-call"]("room", undefined, ACCESS);
  const b = connect(store, "b");
  await b["join-call"]("room", undefined, ACCESS);
  await b.disconnect();
  assert.deepEqual(sent.at(-1), [["a"], "user-left", "b"]);
});

test("members of a crashed instance are removed when someone joins", async () => {
  const { sent, connect, crash } = createFakeServer();
  const store = createRoomStore();
  await connect(store, "a")["join-call"]("room", "Ann", ACCESS);
  await connect(store, "ghost")["join-call"]("room", "Ghost", ACCESS);
  crash("ghost"); // still in the store, but no longer connected
  sent.length = 0;

  await connect(store, "b")["join-call"]("room", "Bob", ACCESS);
  assert.deepEqual(sent, [
    [["a"], "user-left", "ghost"],
    [["a", "b"], "user-joined", "b", ["a", "b"], { a: "Ann", b: "Bob" }],
  ]);
});

test("joining needs a started meeting and its password", async () => {
  const { sent, connect } = createFakeServer();
  const store = createRoomStore();
  const b = connect(store, "b");
  await b["join-call"]("room", "Bob", { password: "test-room" });
  assert.deepEqual(sent.at(-1), [["b"], "join-rejected", "not-started"]);

  await connect(store, "a")["join-call"]("room", "Ann", ACCESS);
  for (const access of [undefined, { password: "" }, { password: "wrong", create: true }]) {
    await b["join-call"]("room", "Bob", access);
    assert.deepEqual(sent.at(-1), [["b"], "join-rejected", "wrong-password"]);
  }
  assert.deepEqual(store.getMembers("room"), ["a"]);

  await b["join-call"]("room", "Bob", { password: "test-room" });
  assert.deepEqual(store.getMembers("room"), ["a", "b"]);
});

test("check-meeting answers without joining", async () => {
  const { sent, connect } = createFakeServer();
  const store = createRoomStore();
  const b = connect(store, "b");
  const check = async (access) => {
    let answer;
    await b["check-meeting"]("room", access, (problem) => (answer = problem));
    return answer;
  };
  assert.equal(await check(null), "not-started");
  assert.equal(await check({ password: "test-room" }), "not-started");
  assert.equal(await check(ACCESS), null);

  await connect(store, "a")["join-call"]("room", "Ann", ACCESS);
  sent.length = 0;
  assert.equal(await check(null), null);
  assert.equal(await check({ password: "wrong" }), "wrong-password");
  assert.equal(await check({}), "wrong-password");
  assert.equal(await check({ password: "test-room" }), null);
  assert.equal(await check(ACCESS), "code-in-use");
  assert.deepEqual(store.getMembers("room"), ["a"]);
  assert.deepEqual(sent, []);
  await b["check-meeting"]("room", null); // no reply function: ignored
});

test("too many wrong passwords block both checking and joining, but right ones never count", async () => {
  const limiter = createGuessLimiter({ maxPerTarget: 2 });
  const { sent, connect } = createFakeServer(undefined, (roomId) => limiter("ip", roomId));
  const store = createRoomStore();
  await connect(store, "a")["join-call"]("room", "Ann", ACCESS);
  const b = connect(store, "b");
  const check = async (password) => {
    let answer;
    await b["check-meeting"]("room", { password }, (problem) => (answer = problem));
    return answer;
  };
  for (let i = 0; i < 3; i++) assert.equal(await check("test-room"), null);

  assert.equal(await check("wrong"), "wrong-password");
  await b["join-call"]("room", "Bob", { password: "wrong", create: true });
  assert.deepEqual(sent.at(-1), [["b"], "join-rejected", "wrong-password"]);

  assert.equal(await check("test-room"), "too-many-attempts");
  await b["join-call"]("room", "Bob", { password: "test-room" });
  assert.deepEqual(sent.at(-1), [["b"], "join-rejected", "too-many-attempts"]);
  assert.deepEqual(store.getMembers("room"), ["a"]);
});

test("a disconnect right after a join still leaves the room", async () => {
  const { connect } = createFakeServer();
  const store = createRoomStore();
  const a = connect(store, "a");
  a["join-call"]("room", undefined, ACCESS);
  await a.disconnect();
  assert.deepEqual(store.getMembers("room"), []);
});
