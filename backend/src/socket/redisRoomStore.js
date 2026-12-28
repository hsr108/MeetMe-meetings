import { randomUUID } from "node:crypto";
import { MAX_MESSAGES_PER_ROOM, MAX_PEOPLE_PER_ROOM } from "./roomStore.js";

// Same contract as createRoomStore, but asynchronous and shared by every server instance.
// Joining and leaving touch several keys, so they run as Lua scripts, which Redis executes
// atomically: two instances can never both see themselves as first in or last out.
//
// Keys: <prefix>socket:<socketId> = roomId
//       <prefix>room:<roomId>:members (list) | :names (hash) | :session | :password | :messages (list)

const DEFAULT_PREFIX = "meetme:";
// shortcut: keys expire 24h after the last join so an abandoned room cannot leak forever;
// refresh them periodically if a single call may ever last longer than that.
const TTL_SECONDS = 24 * 60 * 60;

// The scripts build key names themselves, which Redis Cluster does not allow; a single
// Redis server (or primary + replicas) is assumed.
const LEAVE_FUNCTION = `
local function leave(prefix, socketId)
  local socketKey = prefix .. 'socket:' .. socketId
  local roomId = redis.call('GET', socketKey)
  if not roomId then return {} end
  local room = prefix .. 'room:' .. roomId
  local sessionId = redis.call('GET', room .. ':session') or ''
  redis.call('DEL', socketKey)
  redis.call('LREM', room .. ':members', 0, socketId)
  redis.call('HDEL', room .. ':names', socketId)
  local remaining = redis.call('LRANGE', room .. ':members', 0, -1)
  if #remaining == 0 then
    redis.call('DEL', room .. ':names', room .. ':session', room .. ':password', room .. ':messages')
  end
  return { roomId, sessionId, remaining }
end
`;

const LEAVE_SCRIPT = `${LEAVE_FUNCTION}
return leave(ARGV[1], ARGV[2])`;

const JOIN_SCRIPT = `${LEAVE_FUNCTION}
local prefix, socketId, roomId, name, newSessionId, ttl, maxPeople, passwordHash, create = unpack(ARGV)
local socketKey = prefix .. 'socket:' .. socketId
local room = prefix .. 'room:' .. roomId
local current = redis.call('GET', socketKey)
if current ~= roomId then
  local count = redis.call('LLEN', room .. ':members')
  if count == 0 and create ~= 'true' then return 'not-started' end
  if count > 0 and redis.call('GET', room .. ':password') ~= passwordHash then
    return 'wrong-password'
  end
  if count >= tonumber(maxPeople) then return 'room-full' end
  if count == 0 then redis.call('SET', room .. ':password', passwordHash) end
end
local left = {}
if current and current ~= roomId then left = leave(prefix, socketId) end

redis.call('SET', room .. ':session', newSessionId, 'NX')
if current ~= roomId then redis.call('RPUSH', room .. ':members', socketId) end
redis.call('HSET', room .. ':names', socketId, name)
redis.call('SET', socketKey, roomId, 'EX', ttl)
for _, suffix in ipairs({ ':members', ':names', ':session', ':password', ':messages' }) do
  redis.call('EXPIRE', room .. suffix, ttl)
end
return {
  redis.call('LRANGE', room .. ':members', 0, -1),
  redis.call('HGETALL', room .. ':names'),
  redis.call('GET', room .. ':session'),
  left
}`;

// Skips rooms that emptied meanwhile, so a late message can't leak into the next call there.
const ADD_MESSAGE_SCRIPT = `
local prefix, roomId, message, max, ttl = unpack(ARGV)
local room = prefix .. 'room:' .. roomId
if redis.call('EXISTS', room .. ':members') == 0 then return end
redis.call('RPUSH', room .. ':messages', message)
redis.call('LTRIM', room .. ':messages', -tonumber(max), -1)
redis.call('EXPIRE', room .. ':messages', ttl)`;

const parseLeft = ([roomId, sessionId, remaining]) =>
  roomId === undefined ? null : { roomId, remaining, sessionId };

// HGETALL inside a script returns [field, value, field, value, …].
const parseHash = (flat) =>
  Object.fromEntries(
    flat.flatMap((field, i) => (i % 2 === 0 ? [[field, flat[i + 1]]] : []))
  );

export const createRedisRoomStore = (
  client,
  { createSessionId = randomUUID, prefix = DEFAULT_PREFIX } = {}
) => {
  const run = (script, ...args) => client.eval(script, { arguments: [prefix, ...args.map(String)] });
  const roomKey = (roomId, suffix) => `${prefix}room:${roomId}:${suffix}`;
  const socketKey = (socketId) => `${prefix}socket:${socketId}`;

  const getRoom = async (socketId) => (await client.get(socketKey(socketId))) ?? undefined;

  const getMembers = (roomId) => client.lRange(roomKey(roomId, "members"), 0, -1);

  const getNames = async (roomId) => ({ ...(await client.hGetAll(roomKey(roomId, "names"))) });

  const getMessages = async (roomId) =>
    (await client.lRange(roomKey(roomId, "messages"), 0, -1)).map((json) => JSON.parse(json));

  const hasPassword = async (roomId, passwordHash) =>
    (await client.get(roomKey(roomId, "password"))) === passwordHash;

  const leave = async (socketId) => parseLeft(await run(LEAVE_SCRIPT, socketId));

  const join = async (roomId, socketId, name = "", { passwordHash = "", create = true } = {}) => {
    const joined = await run(
      JOIN_SCRIPT, socketId, roomId, name, createSessionId(), TTL_SECONDS, MAX_PEOPLE_PER_ROOM,
      passwordHash, create
    );
    if (typeof joined === "string") return { rejected: joined };
    const [members, names, sessionId, left] = joined;
    return { members, names: parseHash(names), sessionId, left: parseLeft(left) };
  };

  const addMessage = (roomId, message) =>
    run(ADD_MESSAGE_SCRIPT, roomId, JSON.stringify(message), MAX_MESSAGES_PER_ROOM, TTL_SECONDS);

  const areInSameRoom = async (socketIdA, socketIdB) => {
    const [roomA, roomB] = await client.mGet([socketKey(socketIdA), socketKey(socketIdB)]);
    return roomA !== null && roomA === roomB;
  };

  return {
    join,
    leave,
    getRoom,
    getMembers,
    getNames,
    getMessages,
    hasPassword,
    addMessage,
    areInSameRoom,
  };
};
