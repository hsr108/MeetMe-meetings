import io from "socket.io-client";
import server from "../config/environment.js";
import { SIGNALING_EVENTS } from "../features/meeting/signaling/signalingEvents.js";

const TIMEOUT_MS = 8000;

// Asks the server, over a short-lived socket, whether a meeting can be entered. Resolves to null
// when it can, else to "not-started" | "wrong-password" | "code-in-use" | "too-many-attempts"
// | "unavailable".
// Without access ({ password, create }) it only checks that the meeting is running.
export const checkMeeting = async (meetingCode, access = null) => {
  const socket = io(server, { transports: ["websocket"], forceNew: true });
  try {
    return await socket
      .timeout(TIMEOUT_MS)
      .emitWithAck(SIGNALING_EVENTS.checkMeeting, meetingCode, access);
  } catch {
    return "unavailable";
  } finally {
    socket.disconnect();
  }
};
