import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearMeetingAccess,
  getMeetingAccess,
  saveMeetingAccess,
} from "../../../utils/sessionPreferences.js";
import { useAuth } from "../../../hooks/useAuth.js";
import { useDisplayName } from "../../../hooks/useDisplayName.js";
import { fetchIceServers } from "../../../api/iceServersApi.js";
import { ROUTES } from "../../../config/routes.js";
import { stopStream } from "../media/mediaStreams.js";
import { getCurrentRoomId } from "../signaling/signalingEvents.js";
import { createPeerMesh } from "../webrtc/peerMesh.js";
import { useSignaling } from "./useSignaling.js";
import { useRemoteVideos } from "./useRemoteVideos.js";
import { useUserMedia } from "./useUserMedia.js";
import { useScreenShare } from "./useScreenShare.js";
import { useChat } from "./useChat.js";
import { useWakeLock } from "./useWakeLock.js";

// Wires media, WebRTC mesh, signaling and chat together for VideoMeetPage.
export const useMeeting = ({ onRejected }) => {
  useWakeLock();
  // Logged-in name when signed in, else the guest name (updates once the login check finishes).
  const username = useDisplayName();
  const { currentUser, isAuthReady } = useAuth();
  const [hasIceServers, setHasIceServers] = useState(false);
  const [isRoomFull, setIsRoomFull] = useState(false);
  const localVideoRef = useRef(null);
  const shareRef = useRef(null); // the running screen share (see createScreenShare), if any
  const handlersRef = useRef({});

  // Signaling starts after ICE servers were loaded and the login check finished, so the name sent with join-call is already the account name.
  const { selfIdRef, sendSignal, sendChatMessage } = useSignaling(
    hasIceServers && isAuthReady,
    handlersRef
  );
  const remote = useRemoteVideos();
  const [mesh] = useState(() =>
    createPeerMesh({ sendSignal, onRemoteStream: remote.upsertRemoteStream })
  );

  const showLocal = useCallback((stream) => {
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;
  }, []);

  const media = useUserMedia({ mesh, showLocal, shareRef });
  const screenShare = useScreenShare({
    mesh,
    showLocal,
    restoreUserMedia: media.acquireUserMedia,
    shareRef,
  });
  const chat = useChat({ selfIdRef, sendChatMessage, username });

  useEffect(() => {
    let cancelled = false;
    fetchIceServers().then((iceServers) => {
      if (cancelled) return;
      mesh.setIceServers(iceServers);
      setHasIceServers(true);
    });
    return () => {
      cancelled = true;
    };
  }, [mesh]);

  useEffect(() => () => mesh.dispose(), [mesh]);

  useEffect(() => {
    handlersRef.current = {
      displayName: username,
      // After a reconnect our socket id changed, so every old peer connection is stale.
      onConnect: (previousId) => {
        if (!previousId) return;
        mesh.closeAll();
        remote.clearRemoteVideos();
      },
      onSignal: mesh.handleSignal,
      // The newcomer sends offers; existing members just prepare a connection for it.
      onUserJoined: (joinedId, members, names) => {
        remote.setParticipantNames(names ?? {});
        mesh.addPeers(members, selfIdRef.current);
        if (joinedId === selfIdRef.current) {
          setIsRoomFull(false);
          mesh.offerTo(members);
          // Once in, a reconnect may reopen the room if everyone dropped out at the same time.
          const roomId = getCurrentRoomId();
          saveMeetingAccess(roomId, { ...getMeetingAccess(roomId), create: true });
        }
      },
      onRoomFull: () => setIsRoomFull(true),
      onJoinRejected: onRejected,
      onUserLeft: (socketId) => {
        mesh.removePeer(socketId);
        remote.removeRemoteVideo(socketId);
      },
      onChatMessage: chat.receiveMessage,
    };
  });

  // Full reload releases camera/mic and every peer connection. Signed-in users go back to
  // their home page (the auth cookie is still valid), guests to the landing page.
  // Coming back later asks for the password again, and never reopens a meeting that ended.
  const endCall = () => {
    clearMeetingAccess(getCurrentRoomId());
    stopStream(localVideoRef.current?.srcObject);
    window.location.href = currentUser ? ROUTES.home : ROUTES.landing;
  };

  return {
    username,
    isRoomFull,
    localVideoRef,
    remote,
    media,
    screenShare,
    chat,
    endCall,
  };
};
