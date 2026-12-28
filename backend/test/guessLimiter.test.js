import { mock, test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import User from "../src/models/User.js";
import { Login } from "../src/controllers/authController.js";
import { getClientIp } from "../src/utils/clientIp.js";
import { createGuessLimiter } from "../src/utils/guessLimiter.js";

test("guesses are limited per target and per IP until the window ends", () => {
  let time = 0;
  const guess = createGuessLimiter({ maxPerTarget: 2, maxPerIp: 3, now: () => time });
  assert.ok(guess("ip1", "ann"));
  assert.ok(guess("ip1", "ann"));
  assert.equal(guess("ip1", "ann"), null);
  assert.ok(guess("ip2", "ann")); // someone else is not locked out
  assert.ok(guess("ip1", "bob"));
  assert.equal(guess("ip1", "cat"), null); // 3 wrong from this IP
  time = 15 * 60 * 1000;
  assert.ok(guess("ip1", "ann"));
});

test("right passwords do not use up attempts", () => {
  const guess = createGuessLimiter({ maxPerTarget: 1, maxPerIp: 1 });
  for (let i = 0; i < 5; i++) guess("ip", "ann")();
  assert.ok(guess("ip", "ann"));
});

test("client IP trusts only our own proxies and groups an IPv6 network", () => {
  const ip = (remoteAddress, forwarded, hops) =>
    getClientIp({ headers: { "x-forwarded-for": forwarded }, socket: { remoteAddress } }, hops);
  assert.equal(ip("::ffff:1.2.3.4", "9.9.9.9", 0), "1.2.3.4");
  assert.equal(ip("10.0.0.1", "fake, 1.2.3.4", 1), "1.2.3.4");
  assert.equal(ip("10.0.0.1", undefined, 1), "10.0.0.1");
  assert.equal(ip("2001:db8:1:2:3:4:5:6"), "2001:db8:1:2");
  assert.equal(ip("2001:db8::a:b:c:d"), "2001:db8:0:0");
  assert.equal(ip("::1"), "0:0:0:0");
});

test("login refuses the 11th guess, whether by username or email", async (t) => {
  const ann = { _id: "ann-id", password: await bcrypt.hash("right-password", 4) };
  mock.method(User, "findOne", async () => ann);
  t.after(() => mock.restoreAll());

  const login = async (username, password) => {
    const res = { code: 200 };
    res.status = (code) => ((res.code = code), res);
    res.json = (body) => ((res.body = body), res);
    const req = { body: { username, password }, headers: {}, socket: { remoteAddress: "1.1.1.1" } };
    await Login(req, res);
    return res;
  };
  // Sent together: parallel guesses must not slip through.
  const names = Array.from({ length: 12 }, (_, i) => (i % 2 ? "ann" : "ann@example.com"));
  const codes = (await Promise.all(names.map((name) => login(name, "wrong")))).map((r) => r.code);
  assert.equal(codes.filter((code) => code === 200).length, 10);

  const blocked = await login("ann", "right-password");
  assert.equal(blocked.code, 429);
  assert.match(blocked.body.message, /Too many/);
});
