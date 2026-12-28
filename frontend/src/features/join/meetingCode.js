// Meeting code: 3 letters, 3 digits, 3 letters (e.g. abc123xyz or abc-123-xyz).
const MEETING_CODE_PATTERN = /^[A-Za-z]{3}-?\d{3}-?[A-Za-z]{3}$/;

export const isValidMeetingCode = (code) => MEETING_CODE_PATTERN.test(code.trim());

// Canonical form used for URLs and signaling rooms: "ABC-123-xyz" → "abc123xyz".
export const normalizeMeetingCode = (code) => code.trim().toLowerCase().replace(/-/g, "");

// "abc123xyz" → "abc-123-xyz", easier to read out or type.
export const formatMeetingCode = (code) => code.replace(/^(.{3})(.{3})(.{3})$/, "$1-$2-$3");

const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const DIGITS = "0123456789";

export const createMeetingCode = () => {
  const pick = (alphabet) => (value) => alphabet[value % alphabet.length];
  const random = [...crypto.getRandomValues(new Uint32Array(9))];
  return [
    ...random.slice(0, 3).map(pick(LETTERS)),
    ...random.slice(3, 6).map(pick(DIGITS)),
    ...random.slice(6).map(pick(LETTERS)),
  ].join("");
};

// The server enforces this too; keep in sync with backend/src/socket/socketValidators.js.
export const MIN_MEETING_PASSWORD_LENGTH = 4;
