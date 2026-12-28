import { scrypt } from "node:crypto";
import { promisify } from "node:util";
import {
  isValidRoomId,
  isValidMeetingPassword,
  isValidSignal,
  isValidChatMessage,
  normalizeSender,
} from "./socketValidators.js";
import { getSocketUser } from "./socketAuth.js";

// Socket events (contract shared with frontend/src/features/meeting/signaling):
//   in:  check-meeting(roomId, access | null, reply) | join-call(roomId, displayName, access) | signal(toId, json) | chat-message(text, sender)
//        access = { password, create }; `create` allows starting a meeting
//   out: user-joined(id, members, namesById) | user-left(id) | signal(fromId, json)
//        chat-message(text, sender, senderSocketId) | room-full()
//        join-rejected("wrong-password" | "not-started" | "too-many-attempts")

const deriveKey = promisify(scrypt);
// The room id is the salt: the same password must give the same hash for everyone in a room.
const hashPassword = async (password, roomId) =>
  (await deriveKey(password, roomId, 32)).toString("hex");

// Slows guessing down further, on top of the limit on wrong passwords (utils/guessLimiter.js).
const WRONG_PASSWORD_DELAY_MS = 1000;
const delayWrongPassword = () =>
  new Promise((resolve) => setTimeout(resolve, WRONG_PASSWORD_DELAY_MS));

// Persistence hooks (see callSessionRecorder.js); a no-op by default, e.g. in tests.
const NO_RECORDER = { onParticipantJoined: () => {}, onSessionEnded: () => {} };

// Limits password guesses for a room (see utils/guessLimiter.js); no limit by default.
const NO_LIMIT = () => () => {};

const replayChatHistory = (socket, messages) => {
  messages.forEach((message) => {
    socket.emit("chat-message", message.data, message.sender, message["socket-id-sender"]);
  });
};

// `store` is a room store from roomStore.js (sync) or redisRoomStore.js (async).
export const registerSocketHandlers = (
  io,
  socket,
  store,
  recorder = NO_RECORDER,
  limitGuesses = NO_LIMIT
) => {
  // Runs this socket's events one at a time: with an async store, a quick disconnect could
  // otherwise overtake its own join and leave a ghost member behind.
  let queue = Promise.resolve();
  const inOrder = (event, handler) =>
    socket.on(event, (...args) => {
      queue = queue
        .then(() => handler(...args))
        .catch((err) => console.error(`Socket event ${event} failed:`, err));
      return queue;
    });

  // Tells the rest of the room someone left, or closes the session if nobody is left.
  const handleLeft = (left, socketId = socket.id) => {
    if (!left) return;
    if (left.remaining.length > 0) io.to(left.remaining).emit("user-left", socketId);
    else recorder.onSessionEnded(left.sessionId);
  };

  // Members of an instance that crashed never sent "disconnect" and still sit in Redis.
  const removeDeadMembers = async (roomId) => {
    const members = await store.getMembers(roomId);
    if (members.length === 0) return;
    const live = new Set((await io.in(members).fetchSockets()).map(({ id }) => id));
    for (const id of members.filter((member) => !live.has(member))) {
      handleLeft(await store.leave(id), id);
    }
  };

  // Why this access would be refused, or null if it is fine (without access: if the meeting is on).
  const findProblem = async (roomId, access) => {
    if (!isValidRoomId(roomId)) return "not-started";
    await removeDeadMembers(roomId).catch((err) =>
      console.error("Checking for dead members failed:", err.message)
    );
    const isRunning = (await store.getMembers(roomId)).length > 0;
    if (access?.create === true) return isRunning ? "code-in-use" : null;
    if (!isRunning) return "not-started";
    if (!access) return null;
    const notWrong = limitGuesses(roomId);
    if (!notWrong) return "too-many-attempts";
    const isRight =
      isValidMeetingPassword(access.password) &&
      (await store.hasPassword(roomId, await hashPassword(access.password, roomId)));
    if (isRight) {
      notWrong();
      return null;
    }
    await delayWrongPassword();
    return "wrong-password";
  };

  // Lets the lobby answer before anyone is taken into the call. join-call checks again.
  inOrder("check-meeting", async (roomId, access, reply) => {
    if (typeof reply === "function") reply(await findProblem(roomId, access));
  });

  inOrder("join-call", async (roomId, displayName, access) => {
    if (!isValidRoomId(roomId)) return;
    if (!isValidMeetingPassword(access?.password)) {
      return socket.emit("join-rejected", "wrong-password");
    }
    const notWrong = limitGuesses(roomId);
    if (!notWrong) return socket.emit("join-rejected", "too-many-attempts");

    // If an instance doesn't answer in time, keep everyone rather than block the join.
    await removeDeadMembers(roomId).catch((err) =>
      console.error("Checking for dead members failed:", err.message)
    );
    const name = normalizeSender(displayName);
    let joined;
    try {
      joined = await store.join(roomId, socket.id, name, {
        passwordHash: await hashPassword(access.password, roomId),
        create: access.create === true,
      });
    } finally {
      if (joined?.rejected !== "wrong-password") notWrong();
    }
    if (joined.rejected === "room-full") return socket.emit("room-full");
    if (joined.rejected) {
      if (joined.rejected === "wrong-password") await delayWrongPassword();
      return socket.emit("join-rejected", joined.rejected);
    }
    const { members, names, sessionId, left } = joined;
    handleLeft(left);
    io.to(members).emit("user-joined", socket.id, members, names);
    replayChatHistory(socket, await store.getMessages(roomId));

    const user = getSocketUser(socket);
    recorder.onParticipantJoined({ sessionId, roomId, name, username: user?.username ?? null });
  });

  // Relay WebRTC offers/answers/ICE only between members of the same room.
  inOrder("signal", async (toId, message) => {
    if (!isValidSignal(toId, message)) return;
    if (!(await store.areInSameRoom(socket.id, toId))) return;
    io.to(toId).emit("signal", socket.id, message);
  });

  // Broadcasts to everyone in the room, including the sender (the client relies on this echo).
  inOrder("chat-message", async (data, sender) => {
    const roomId = await store.getRoom(socket.id);
    if (roomId === undefined || !isValidChatMessage(data)) return;

    const senderName = normalizeSender(sender);
    await store.addMessage(roomId, { sender: senderName, data, "socket-id-sender": socket.id });
    io.to(await store.getMembers(roomId)).emit("chat-message", data, senderName, socket.id);
  });

  inOrder("disconnect", async () => {
    handleLeft(await store.leave(socket.id));
  });
};
