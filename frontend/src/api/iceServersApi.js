import axios from "axios";
import server from "../config/environment.js";
import { FALLBACK_ICE_SERVERS } from "../features/meeting/constants.js";

// STUN/TURN servers from the backend; public STUN only if the request fails.
export const fetchIceServers = async () => {
  try {
    return (await axios.get(`${server}ice-servers`)).data.iceServers ?? FALLBACK_ICE_SERVERS;
  } catch (e) {
    console.warn("Could not load ICE servers, using public STUN only:", e.message);
    return FALLBACK_ICE_SERVERS;
  }
};
