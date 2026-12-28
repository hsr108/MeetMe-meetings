import { createClient } from "redis";

// Two connections: a Redis connection in subscribe mode cannot run normal commands.
// Both keep reconnecting on their own after a Redis outage.
export const connectRedis = async (url) => {
  const client = createClient({ url });
  const subscriber = client.duplicate();
  [client, subscriber].forEach((connection) =>
    connection.on("error", (err) => console.error("Redis error:", err.message))
  );
  await Promise.all([client.connect(), subscriber.connect()]);
  console.log("Redis connected (rooms are shared between instances)");
  return { client, subscriber };
};
