import { test } from "node:test";
import assert from "node:assert/strict";
import { createIceServers } from "../src/services/iceServers.js";

test("only STUN is returned unless TURN is fully configured", () => {
  assert.equal(createIceServers().length, 1);
  assert.equal(createIceServers({ turnUrls: ["turn:t:3478"] }).length, 1);
  assert.equal(createIceServers({ turnUrls: [], turnSecret: "s" }).length, 1);
});

test("TURN credentials expire in 12 hours and are signed with the shared secret", () => {
  const [, turn] = createIceServers({ turnUrls: ["turn:t:3478"], turnSecret: "secret" }, 0);
  assert.deepEqual(turn, {
    urls: ["turn:t:3478"],
    username: "43200",
    // printf 43200 | openssl dgst -sha1 -hmac secret -binary | base64
    credential: "dVGE3tJTn1HDON4HgvRlERgBtmo=",
  });
});
