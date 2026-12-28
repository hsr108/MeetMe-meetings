const IS_LOCALHOST =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

// VITE_API_URL overrides everything; set it when the backend is hosted on another domain.
// Dev server: same origin; vite.config.js proxies /users, /auth and /socket.io to the backend,
//   so it works from other devices (http://<LAN-IP>:5173) and over dev HTTPS.
// Production build: same origin, or the local backend when opened on localhost.
const LOCAL_API_URL = "http://localhost:5001/";

const resolveServer = () => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  if (IS_LOCALHOST && !import.meta.env.DEV) return LOCAL_API_URL;
  return `${window.location.origin}/`;
};

const server = resolveServer();

export default server;
