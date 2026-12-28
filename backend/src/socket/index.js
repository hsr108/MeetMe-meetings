import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { createRoomStore } from "./roomStore.js";
import { createRedisRoomStore } from "./redisRoomStore.js";
import { registerSocketHandlers } from "./registerSocketHandlers.js";
import { createCallSessionRecorder } from "./callSessionRecorder.js";

// With `redis` ({ client, subscriber }) several instances act as one server: the adapter
// forwards emits between them and rooms live in Redis. Without it, state is per process.
const connectToSocket = (server, { clientOrigins, redis }) => {
  const io = new Server(server, {
    cors: {
      origin: clientOrigins,
      methods: ["GET", "POST"],
      credentials: true,
    },
    // A phone that locks or loses Wi-Fi is noticed within 25s (default 45s), so its frozen
    // tile does not linger next to the new one after it reconnects.
    pingInterval: 10_000,
    pingTimeout: 15_000,
    adapter: redis && createAdapter(redis.client, redis.subscriber),
  });
  const store = redis ? createRedisRoomStore(redis.client) : createRoomStore();
  const recorder = createCallSessionRecorder();

  io.on("connection", (socket) => {
    registerSocketHandlers(io, socket, store, recorder);
  });

  return io;
};

export { connectToSocket };
