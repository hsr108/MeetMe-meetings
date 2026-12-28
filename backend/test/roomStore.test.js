import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { connectRedis } from "../src/db/connectRedis.js";
import { createRoomStore, MAX_MESSAGES_PER_ROOM, MAX_PEOPLE_PER_ROOM } from "../src/socket/roomStore.js";
import { createRedisRoomStore } from "../src/socket/redisRoomStore.js";

// Both stores must behave the same. The Redis cases run only when REDIS_URL is set (as in CI).
const stores = { memory: createRoomStore };

if (process.env.REDIS_URL) {
  const { client, subscriber } = await connectRedis(process.env.REDIS_URL);
  const prefix = `test:${randomUUID()}:`;
  stores.redis = (options) =>
    createRedisRoomStore(client, { ...options, prefix: `${prefix}${randomUUID()}:` });
  after(async () => {
    for await (const keys of client.scanIterator({ MATCH: `${prefix}*` })) {
      if (keys.length > 0) await client.del(keys);
    }
    await Promise.all([client.close(), subscriber.close()]);
  });
}

for (const [label, createStore] of Object.entries(stores)) {
  test(`${label}: join adds members in order and is idempotent`, async () => {
    const store = createStore();
    await store.join("room", "a");
    await store.join("room", "b");
    const { members } = await store.join("room", "a");
    assert.deepEqual(members, ["a", "b"]);
    assert.equal(await store.getRoom("b"), "room");
  });

  test(`${label}: joining another room leaves the previous one`, async () => {
    const store = createStore({ createSessionId: () => "s1" });
    await store.join("r1", "a");
    await store.join("r1", "b");
    const { left } = await store.join("r2", "a");
    assert.deepEqual(left, { roomId: "r1", remaining: ["b"], sessionId: "s1" });
    assert.deepEqual(await store.getMembers("r1"), ["b"]);
  });

  test(`${label}: leave removes empty rooms and their chat history`, async () => {
    const store = createStore({ createSessionId: () => "s1" });
    await store.join("room", "a");
    await store.addMessage("room", { sender: "x", data: "hi", "socket-id-sender": "a" });
    assert.deepEqual(await store.leave("a"), { roomId: "room", remaining: [], sessionId: "s1" });
    assert.deepEqual(await store.getMembers("room"), []);
    assert.deepEqual(await store.getMessages("room"), []);
    assert.equal(await store.leave("a"), null);
  });

  test(`${label}: chat history is capped`, async () => {
    const store = createStore();
    await store.join("room", "a");
    for (let i = 0; i < MAX_MESSAGES_PER_ROOM + 5; i++) {
      await store.addMessage("room", { sender: "x", data: String(i), "socket-id-sender": "a" });
    }
    const history = await store.getMessages("room");
    assert.equal(history.length, MAX_MESSAGES_PER_ROOM);
    assert.equal(history[0].data, "5");
  });

  test(`${label}: areInSameRoom only matches members of one room`, async () => {
    const store = createStore();
    await store.join("r1", "a");
    await store.join("r1", "b");
    await store.join("r2", "c");
    assert.equal(await store.areInSameRoom("a", "b"), true);
    assert.equal(await store.areInSameRoom("a", "c"), false);
    assert.equal(await store.areInSameRoom("a", "unknown"), false);
  });

  test(`${label}: a session id lasts from the first join until the room empties`, async () => {
    let next = 0;
    const store = createStore({ createSessionId: () => `s${++next}` });
    assert.equal((await store.join("room", "a", "Ann")).sessionId, "s1");
    assert.equal((await store.join("room", "b", "Bob")).sessionId, "s1");
    assert.deepEqual(await store.getNames("room"), { a: "Ann", b: "Bob" });
    await store.leave("a");
    assert.equal((await store.leave("b")).sessionId, "s1");
    assert.notEqual((await store.join("room", "c", "Cy")).sessionId, "s1");
  });

  test(`${label}: a message to an empty room is not kept for the next call`, async () => {
    const store = createStore();
    await store.join("room", "a");
    await store.leave("a");
    await store.addMessage("room", { sender: "x", data: "late", "socket-id-sender": "a" });
    await store.join("room", "b");
    assert.deepEqual(await store.getMessages("room"), []);
  });

  test(`${label}: a full room rejects newcomers but not its own members`, async () => {
    const store = createStore();
    await store.join("other", "e");
    // At the same time, so the limit must hold without the callers taking turns.
    const results = await Promise.all(["a", "b", "c", "d", "e", "f"].map((id) => store.join("room", id)));
    assert.equal(results.filter(({ rejected }) => !rejected).length, MAX_PEOPLE_PER_ROOM);
    assert.equal((await store.getMembers("room")).length, MAX_PEOPLE_PER_ROOM);
    assert.equal(await store.getRoom("e"), "other"); // a rejected join keeps the current room
    assert.equal((await store.join("room", "a")).rejected, undefined);
  });

  test(`${label}: the password lasts until the room empties`, async () => {
    const store = createStore();
    const join = async (id, passwordHash, create) =>
      (await store.join("room", id, id, { passwordHash, create })).rejected;
    assert.equal(await join("a", "p1", false), "not-started");
    assert.equal(await join("a", "p1", true), undefined);
    assert.equal(await join("b", "p2", true), "wrong-password");
    assert.equal(await join("b", "p1", false), undefined);
    assert.equal(await store.hasPassword("room", "p1"), true);
    assert.equal(await store.hasPassword("room", "p2"), false);
    await store.leave("a");
    await store.leave("b");
    assert.equal(await join("c", "p2", true), undefined);
  });
}
