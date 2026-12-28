import { createServer } from "node:http";
import { env, assertRequiredEnv } from "./src/config/env.js";
import { createApp } from "./src/createApp.js";
import { connectDatabaseWithRetry } from "./src/db/connectDatabase.js";
import { connectRedis } from "./src/db/connectRedis.js";
import { connectToSocket } from "./src/socket/index.js";

const start = async () => {
  assertRequiredEnv();

  const app = createApp(env);
  const server = createServer(app);
  // Waits for Redis: an instance that can't share rooms would split meetings in two.
  const redis = env.redisUrl ? await connectRedis(env.redisUrl) : undefined;
  connectToSocket(server, {
    clientOrigins: env.clientOrigins,
    trustedProxyHops: env.trustedProxyHops,
    redis,
  });

  server.on("error", (err) => {
    const hint = err.code === "EADDRINUSE" ? ` (port ${env.port} is already in use)` : "";
    console.error(`HTTP server error${hint}:`, err.message);
    process.exit(1);
  });

  // Listen first: an unreachable database must not take signaling down with it.
  server.listen(env.port, () => {
    console.log(`Server running on port ${env.port} at http://localhost:${env.port}`);
  });
  connectDatabaseWithRetry(env.mongoUri, env.mongoDbName);
};

try {
  await start();
} catch (err) {
  console.error("Server failed to start:", err.message);
  process.exit(1);
}
