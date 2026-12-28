import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  getGuestName,
  saveGuestName,
  getMeetingAccess,
  saveMeetingAccess,
  clearMeetingAccess,
  saveInitialMediaPreferences,
  getInitialMediaPreferences,
} from "../src/utils/sessionPreferences.js";

beforeEach(() => {
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
});

test("guest name defaults to Guest", () => {
  assert.equal(getGuestName(), "Guest");
  saveGuestName("Ann");
  assert.equal(getGuestName(), "Ann");
});

test("meeting access is kept per meeting", () => {
  saveMeetingAccess("abc123xyz", { password: "p", create: true });
  assert.deepEqual(getMeetingAccess("abc123xyz"), { password: "p", create: true });
  assert.equal(getMeetingAccess("def456uvw"), null);
  clearMeetingAccess("abc123xyz");
  assert.equal(getMeetingAccess("abc123xyz"), null);
});

test("media preferences default to on and round-trip", () => {
  assert.deepEqual(getInitialMediaPreferences(), { video: true, audio: true });
  saveInitialMediaPreferences({ video: false, audio: true });
  assert.deepEqual(getInitialMediaPreferences(), { video: false, audio: true });
});
