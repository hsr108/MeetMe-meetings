import { useCallback, useEffect, useRef } from "react";
import io from "socket.io-client";
import { getMeetingAccess } from "../../../utils/sessionPreferences.js";
import server from "../../../config/environment.js";
import { SIGNALING_EVENTS, getCurrentRoomId } from "../signaling/signalingEvents.js";

const ROOM_FULL_RETRY_MS = 5000;

// Owns the Socket.IO connection. Events are forwarded to handlersRef.current so the
// listeners are registered once and still see the latest handlers.
export const useSignaling = (enabled, handlersRef) => {
  const socketRef = useRef(null);
  const selfIdRef = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;

    // withCredentials sends the auth cookie, so the server knows which account joined.
    const socket = io.connect(server, {
      secure: server.startsWith("https"),
      withCredentials: true,
      // No HTTP long-polling: its requests could each reach a different backend instance.
      transports: ["websocket"],
      reconnectionDelayMax: 2000, // default 5s; a call should come back quickly
    });
    socketRef.current = socket;
    const forward = (name) => (...args) => handlersRef.current[name]?.(...args);

    const joinCall = () => {
      const roomId = getCurrentRoomId();
      const { displayName } = handlersRef.current;
      socket.emit(SIGNALING_EVENTS.joinCall, roomId, displayName, getMeetingAccess(roomId));
    };
    let retryTimer;

    // Fires again after every automatic reconnect, with a new socket id.
    socket.on("connect", () => {
      const previousId = selfIdRef.current;
      selfIdRef.current = socket.id;
      handlersRef.current.onConnect?.(previousId);
      clearTimeout(retryTimer);
      joinCall();
    });
    // Keep trying: someone may leave, and after a dropped connection our own old socket can
    // hold a place until the server notices it is gone.
    socket.on(SIGNALING_EVENTS.roomFull, () => {
      handlersRef.current.onRoomFull?.();
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => socket.connected && joinCall(), ROOM_FULL_RETRY_MS);
    });
    socket.on(SIGNALING_EVENTS.joinRejected, forward("onJoinRejected"));
    socket.on(SIGNALING_EVENTS.signal, forward("onSignal"));
    socket.on(SIGNALING_EVENTS.userJoined, forward("onUserJoined"));
    socket.on(SIGNALING_EVENTS.userLeft, forward("onUserLeft"));
    socket.on(SIGNALING_EVENTS.chatMessage, forward("onChatMessage"));

    return () => {
      clearTimeout(retryTimer);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [enabled, handlersRef]);

  const sendSignal = useCallback((toId, payload) => {
    socketRef.current?.emit(SIGNALING_EVENTS.signal, toId, JSON.stringify(payload));
  }, []);

  const sendChatMessage = useCallback((text, sender) => {
    socketRef.current?.emit(SIGNALING_EVENTS.chatMessage, text, sender);
  }, []);

  return { selfIdRef, sendSignal, sendChatMessage };
};
