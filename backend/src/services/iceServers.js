import { createHmac } from "node:crypto";

const STUN_SERVER = { urls: "stun:stun.l.google.com:19302" };
// Long enough that people joining late in a call can still use the credentials.
const TURN_TTL_SECONDS = 12 * 60 * 60;
const CLOUDFLARE_TIMEOUT_MS = 5000;

// TURN credentials follow coturn's `use-auth-secret` scheme: the username is the expiry time
// and the password its HMAC, so the shared secret itself never reaches the browser.
export const createIceServers = ({ turnUrls = [], turnSecret } = {}, nowMs = Date.now()) => {
  if (turnUrls.length === 0 || !turnSecret) return [STUN_SERVER];
  const username = String(Math.floor(nowMs / 1000) + TURN_TTL_SECONDS);
  const credential = createHmac("sha1", turnSecret).update(username).digest("base64");
  return [STUN_SERVER, { urls: turnUrls, username, credential }];
};

// https://developers.cloudflare.com/realtime/turn/generate-credentials/
const requestCloudflareIceServers = async (keyId, token, ttl) => {
  const response = await fetch(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${keyId}/credentials/generate-ice-servers`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl }),
      signal: AbortSignal.timeout(CLOUDFLARE_TIMEOUT_MS),
    }
  );
  if (!response.ok) throw new Error(`Cloudflare answered ${response.status}`);
  const { iceServers } = await response.json();
  if (!Array.isArray(iceServers)) throw new Error("Cloudflare sent no ICE servers");
  return iceServers;
};

// Returns a function that resolves to the ICE servers for a call: Cloudflare TURN when its key is
// set, else createIceServers. Never rejects, because calls often work without TURN.
export const createIceServerSource = ({ cloudflareTurnKeyId, cloudflareTurnToken, ...own }) => {
  if (!cloudflareTurnKeyId || !cloudflareTurnToken) return async () => createIceServers(own);

  // One set is reused for half its lifetime, so everyone gets at least TURN_TTL_SECONDS and a
  // flood of requests here does not become a flood at Cloudflare.
  let cached = { expiresAt: 0 };
  return async () => {
    if (cached.expiresAt <= Date.now()) {
      cached = {
        request: requestCloudflareIceServers(
          cloudflareTurnKeyId,
          cloudflareTurnToken,
          2 * TURN_TTL_SECONDS
        ),
        expiresAt: Date.now() + TURN_TTL_SECONDS * 1000,
      };
    }
    const current = cached;
    try {
      return await current.request;
    } catch (err) {
      if (cached === current) cached = { expiresAt: 0 }; // try again next time
      console.error("Getting Cloudflare TURN servers failed:", err.message);
      return createIceServers(own);
    }
  };
};
