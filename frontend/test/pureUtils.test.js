import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDate } from "../src/features/history/formatDate.js";
import {
  createMeetingCode,
  formatMeetingCode,
  isValidMeetingCode,
  normalizeMeetingCode,
} from "../src/features/join/meetingCode.js";
import { getCurrentRoomId } from "../src/features/meeting/signaling/signalingEvents.js";

test("formatDate renders dd/mm/yyyy", () => {
  assert.equal(formatDate(new Date(2025, 0, 5).toISOString()), "05/01/2025");
});

test("created meeting codes are valid and format for reading", () => {
  const code = createMeetingCode();
  assert.equal(isValidMeetingCode(code), true);
  assert.equal(normalizeMeetingCode(formatMeetingCode(code)), code);
  assert.equal(formatMeetingCode("abc123xyz"), "abc-123-xyz");
});

test("meeting codes must be 3 letters, 3 digits, 3 letters", () => {
  assert.equal(isValidMeetingCode("abc123xyz"), true);
  assert.equal(isValidMeetingCode(" ABC-123-xyz "), true);
  assert.equal(isValidMeetingCode("12345"), false);
  assert.equal(isValidMeetingCode("ab1234xyz"), false);
  assert.equal(isValidMeetingCode("abc123xyz1"), false);
});

test("meeting codes normalize to one room id", () => {
  assert.equal(normalizeMeetingCode(" ABC-123-xyz "), "abc123xyz");
  assert.equal(normalizeMeetingCode("abc123XYZ"), "abc123xyz");
});

test("room id ignores host and protocol", () => {
  globalThis.window = { location: { pathname: "/ABC-123-xyz" } };
  assert.equal(getCurrentRoomId(), "abc123xyz");
  delete globalThis.window;
});
