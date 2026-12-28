import { createHmac } from "node:crypto";

const STUN_SERVER = { urls: "stun:stun.l.google.com:19302" };
// Long enough that people joining late in a call can still use the credentials.
const TURN_TTL_SECONDS = 12 * 60 * 60;

// TURN credentials follow coturn's `use-auth-secret` scheme: the username is the expiry time
// and the password its HMAC, so the shared secret itself never reaches the browser.
export const createIceServers = ({ turnUrls = [], turnSecret } = {}, nowMs = Date.now()) => {
  if (turnUrls.length === 0 || !turnSecret) return [STUN_SERVER];
  const username = String(Math.floor(nowMs / 1000) + TURN_TTL_SECONDS);
  const credential = createHmac("sha1", turnSecret).update(username).digest("base64");
  return [STUN_SERVER, { urls: turnUrls, username, credential }];
};
