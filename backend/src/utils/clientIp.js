// An IPv6 user owns a whole /64 network, so only that part identifies them. Expects 8 groups or "::".
const toIpv6Network = (ip) => {
  const [head, tail] = ip.split("::").map((part) => (part ? part.split(":") : []));
  const zeros = tail ? Array(Math.max(0, 8 - head.length - tail.length)).fill("0") : [];
  return [...head, ...zeros, ...(tail ?? [])].slice(0, 4).join(":");
};

// The address to count password guesses against. Clients can write anything into
// X-Forwarded-For, so only the entries added by our own `trustedHops` proxies are believed.
export const getClientIp = (req, trustedHops = 0) => {
  const forwarded = (req.headers["x-forwarded-for"] ?? "").split(",").map((ip) => ip.trim());
  const chain = [...forwarded.filter(Boolean), req.socket.remoteAddress ?? "unknown"];
  const ip = (chain.at(-1 - trustedHops) ?? chain[0]).replace(/^::ffff:(?=\d+\.)/i, "");
  return ip.includes(":") ? toIpv6Network(ip) : ip;
};
