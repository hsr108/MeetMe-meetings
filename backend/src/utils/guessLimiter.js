const WINDOW_MS = 15 * 60 * 1000;
const MAX_KEY_LENGTH = 254; // longest valid login; keeps huge inputs out of memory

// Limits password guesses. Call the limiter before checking a password: it returns null when
// there were too many wrong ones, else a function to call if this one was not wrong.
// Counting first means parallel guesses cannot slip through together.
// A target (account, meeting) is limited per IP, so a stranger cannot lock out its owner. The
// limit across targets is higher because a campus or office can share one IP.
// shortcut: counted per server process, so N instances allow N times as many guesses; move the
// counts to Redis when running more than a few.
export const createGuessLimiter = ({ maxPerTarget = 10, maxPerIp = 100, now = Date.now } = {}) => {
  const entries = new Map(); // key → { count, expiresAt }, oldest first

  const removeExpired = () => {
    for (const [key, { expiresAt }] of entries) {
      if (expiresAt > now()) return;
      entries.delete(key);
    }
  };

  const getEntry = (key) => {
    if (!entries.has(key)) entries.set(key, { count: 0, expiresAt: now() + WINDOW_MS });
    return entries.get(key);
  };

  return (ip, target) => {
    removeExpired();
    const byIp = getEntry(ip);
    if (byIp.count >= maxPerIp) return null;
    const byTarget = getEntry(`${ip} ${target.slice(0, MAX_KEY_LENGTH)}`);
    if (byTarget.count >= maxPerTarget) return null;

    byIp.count += 1;
    byTarget.count += 1;
    return () => {
      byIp.count -= 1;
      byTarget.count -= 1;
    };
  };
};
