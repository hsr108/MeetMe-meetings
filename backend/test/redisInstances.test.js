import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { io as connectClient } from "socket.io-client";
import { connectRedis } from "../src/db/connectRedis.js";
import { connectToSocket } from "../src/socket/index.js";

const startInstance = async () => {
  const redis = await connectRedis(process.env.REDIS_URL);
  const server = createServer();
  const io = connectToSocket(server, { clientOrigins: [], redis });
  server.listen(0);
  await once(server, "listening");
  const stop = async () => {
    await io.close();
    await Promise.all([redis.client.close(), redis.subscriber.close()]);
  };
  return { url: `http://localhost:${server.address().port}`, stop };
};

const connect = async ({ url }) => {
  const client = connectClient(url, { transports: ["websocket"], forceNew: true });
  await once(client, "connect");
  return client;
};

test(
  "clients on two instances share one room",
  { skip: !process.env.REDIS_URL && "REDIS_URL is not set", timeout: 20_000 },
  async (t) => {
    const instances = [await startInstance(), await startInstance()];
    const room = `test-${randomUUID()}`;
    const ann = await connect(instances[0]);
    const bob = await connect(instances[1]);
    t.after(async () => {
      ann.close();
      bob.close();
      await Promise.all(instances.map(({ stop }) => stop()));
    });

    const annJoined = once(ann, "user-joined");
    ann.emit("join-call", room, "Ann", { password: "test-room", create: true });
    await annJoined;

    const annSeesBob = once(ann, "user-joined");
    bob.emit("join-call", room, "Bob", { password: "test-room" });
    assert.deepEqual(await annSeesBob, [
      bob.id,
      [ann.id, bob.id],
      { [ann.id]: "Ann", [bob.id]: "Bob" },
    ]);

    const signal = once(ann, "signal");
    bob.emit("signal", ann.id, '{"sdp":{}}');
    assert.deepEqual(await signal, [bob.id, '{"sdp":{}}']);

    const chat = once(bob, "chat-message");
    ann.emit("chat-message", "hello", "Ann");
    assert.deepEqual(await chat, ["hello", "Ann", ann.id]);

    const left = once(ann, "user-left");
    const bobId = bob.id;
    bob.close();
    assert.deepEqual(await left, [bobId]);
  }
);
