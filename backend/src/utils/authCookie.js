import { env } from "../config/env.js";
import { TOKEN_TTL_SECONDS } from "./token.js";

export const AUTH_COOKIE_NAME = "token";

// secure:false on localhost (HTTP); sameSite "none" requires secure:true, so use "lax" locally. lax means the cookie is sent on same-site requests and top-level navigation GET requests from other sites, but not on POST requests from other sites. This is a good balance between security and usability for our app.
const baseCookieOptions = () => ({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: env.isProduction ? "none" : "lax",
});

export const setAuthCookie = (res, token) =>
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...baseCookieOptions(),
    expires: new Date(Date.now() + TOKEN_TTL_SECONDS * 1000),
  });

// Must use the same attributes as setAuthCookie or the browser keeps the old cookie.
export const clearAuthCookie = (res) =>
  res.cookie(AUTH_COOKIE_NAME, "", { ...baseCookieOptions(), expires: new Date(0) });
