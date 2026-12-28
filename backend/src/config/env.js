import dotenv from "dotenv";

dotenv.config();

const DEFAULT_CLIENT_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

const parseList = (value, fallback) =>
  value ? value.split(",").map((item) => item.trim()).filter(Boolean) : fallback;

export const env = {
  port: Number(process.env.PORT) || 5001,
  mongoUri: process.env.MONGO_URI,
  // Own database so MeetMe never shares collections (e.g. `users`) with other apps on the
  // same cluster. Overrides any database name in MONGO_URI (which otherwise defaults to "test").
  mongoDbName: process.env.MONGO_DB_NAME || "meetme",
  tokenKey: process.env.TOKEN_KEY,
  isProduction: process.env.NODE_ENV === "production",
  clientOrigins: parseList(process.env.CLIENT_ORIGINS, DEFAULT_CLIENT_ORIGINS),
  // How many proxies of ours sit in front (nginx, the host's load balancer). See utils/clientIp.js.
  trustedProxyHops: Number(process.env.TRUSTED_PROXY_HOPS) || 0,
  // Optional: without Redis, rooms live in this process's memory (single instance only).
  redisUrl: process.env.REDIS_URL,
  // Optional: without TURN, peers behind strict NATs may fail to connect.
  turnUrls: parseList(process.env.TURN_URL, []),
  turnSecret: process.env.TURN_SECRET,
  // Optional: Cloudflare's hosted TURN, used instead of TURN_URL when both are set.
  cloudflareTurnKeyId: process.env.CLOUDFLARE_TURN_KEY_ID,
  cloudflareTurnToken: process.env.CLOUDFLARE_TURN_TOKEN,
};

// Fail fast instead of starting a server that cannot authenticate or persist data.
export const assertRequiredEnv = () => {
  const missing = [];
  if (!env.mongoUri) missing.push("MONGO_URI");
  if (!env.tokenKey) missing.push("TOKEN_KEY");
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
};
