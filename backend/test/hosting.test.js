import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { createApp } from "../src/createApp.js";
import { createIceServerSource } from "../src/services/iceServers.js";

const CLOUDFLARE = { cloudflareTurnKeyId: "id", cloudflareTurnToken: "token" };
// The unbuilt website's index.html is enough to recognise the page.
const WEBSITE_DIR = fileURLToPath(new URL("../../frontend", import.meta.url));
const WEBSITE = /<div id="root">/;

test("the backend serves the website for pages but not for API calls", async (t) => {
  const server = createApp({ clientOrigins: [], websiteDir: WEBSITE_DIR }).listen(0);
  await once(server, "listening");
  t.after(() => server.close());
  const get = async (path) =>
    (await fetch(`http://localhost:${server.address().port}${path}`)).text();

  // MongoDB is not connected here: pages, also /auth, must open anyway.
  for (const path of ["/", "/auth", "/join", "/abc123xyz"]) {
    assert.match(await get(path), WEBSITE, path);
  }
  for (const path of ["/ice-servers", "/auth/verify_user", "/users/logout"]) {
    assert.doesNotMatch(await get(path), WEBSITE, path);
  }
});

test("Cloudflare TURN servers are fetched once and reused", async (t) => {
  t.after(() => mock.restoreAll());
  const iceServers = [{ urls: ["turn:t"], username: "u", credential: "c" }];
  const request = mock.method(globalThis, "fetch", async () =>
    Response.json({ iceServers }, { status: 201 })
  );
  const getIceServers = createIceServerSource(CLOUDFLARE);
  assert.deepEqual(await Promise.all([getIceServers(), getIceServers()]), [iceServers, iceServers]);
  assert.equal(request.mock.callCount(), 1);
  assert.equal(request.mock.calls[0].arguments[1].headers.Authorization, "Bearer token");
});

test("when Cloudflare fails, calls still get STUN and the next request tries again", async (t) => {
  t.after(() => mock.restoreAll());
  mock.method(console, "error", () => {});
  const request = mock.method(globalThis, "fetch", async () => new Response("", { status: 401 }));
  const getIceServers = createIceServerSource(CLOUDFLARE);
  assert.match((await getIceServers())[0].urls, /^stun:/);
  await getIceServers();
  assert.equal(request.mock.callCount(), 2);
});
