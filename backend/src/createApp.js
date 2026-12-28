import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import userRouter from "./routes/userRoutes.js";
import authRouter from "./routes/authRoutes.js";
import { createIceServerSource } from "./services/iceServers.js";
import requireDatabase from "./middleware/requireDatabase.js";

const BODY_LIMIT = "40kb";
// The built website; only present in the root Dockerfile's image. nginx or Vite serves it otherwise.
const WEBSITE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
// Everything but API calls is a page of the app, also /auth itself. Same rule as frontend/nginx.conf.
const PAGE_PATH = /^\/(?!users\/.|auth\/.|ice-servers$|socket\.io\/)/;

const serveWebsite = (app, dir) => {
  // Vite puts a hash in these file names, so a changed file always has a new address.
  app.use("/assets", express.static(join(dir, "assets"), { immutable: true, maxAge: "1y" }));
  app.use(express.static(dir));
  app.get(PAGE_PATH, (req, res) => res.sendFile(join(dir, "index.html")));
};

export const createApp = ({ clientOrigins, websiteDir = WEBSITE_DIR, ...turnConfig }) => {
  const app = express();
  const getIceServers = createIceServerSource(turnConfig);

  app.use(cors({ origin: clientOrigins, credentials: true }));
  app.use(cookieParser());
  app.use(express.json({ limit: BODY_LIMIT }));
  app.use(express.urlencoded({ limit: BODY_LIMIT, extended: true }));

  if (existsSync(websiteDir)) serveWebsite(app, websiteDir);

  // Public and database-free: guests can join meetings, also while MongoDB is down.
  app.get("/ice-servers", async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ iceServers: await getIceServers() });
  });

  app.use("/users", requireDatabase, userRouter);
  app.use("/auth", requireDatabase, authRouter);

  return app;
};
