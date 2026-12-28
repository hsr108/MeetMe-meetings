import { createBlackSilenceStream, stopStream } from "../media/mediaStreams.js";
import {
  createPeerConnection,
  addLocalTracks,
  replaceLocalTracks,
  sendOffer,
  applyRemoteSignal,
} from "./peerConnection.js";

const TRACK_KINDS = ["audio", "video"];
const BROKEN_STATES = ["disconnected", "failed"];
const REPAIR_DELAY_MS = 4000; // short dropouts mostly recover by themselves

// Full-mesh WebRTC: one RTCPeerConnection per remote participant, all sharing one local stream.
// Every connection always sends one audio and one video track, so switching camera, mic or
// screen only swaps tracks and never needs a new offer.
export const createPeerMesh = ({
  sendSignal,
  onRemoteStream,
  createPlaceholder = createBlackSilenceStream,
}) => {
  const peers = new Map(); // socketId -> RTCPeerConnection
  const offered = new Set(); // peers we sent the first offer to; only we repair those
  const repairTimers = new Map(); // socketId -> timer
  let iceServers = [];
  let localStream = null;
  let placeholder = null; // black/silent stream standing in for a missing camera or mic

  const getPlaceholder = () => (placeholder ??= createPlaceholder());

  const getOutgoingTracks = () =>
    TRACK_KINDS.map((kind) => {
      const isKind = (track) => track.kind === kind;
      return localStream?.getTracks().find(isKind) ?? getPlaceholder().getTracks().find(isKind);
    });

  // Used by connections created afterwards.
  const setIceServers = (servers) => {
    iceServers = servers;
  };

  const stopRepair = (peerId) => {
    clearTimeout(repairTimers.get(peerId));
    repairTimers.delete(peerId);
  };

  // Without this a call stays frozen when e.g. a phone switches from Wi-Fi to mobile data.
  // Repeats until the connection is back or the peer has left.
  const scheduleRepair = (peerId) => {
    if (repairTimers.has(peerId)) return;
    const timer = setTimeout(() => {
      repairTimers.delete(peerId);
      sendOffer(peers.get(peerId), peerId, sendSignal, { iceRestart: true });
      scheduleRepair(peerId);
    }, REPAIR_DELAY_MS);
    repairTimers.set(peerId, timer);
  };

  const handleStateChange = (peerId) => {
    const state = peers.get(peerId)?.connectionState;
    if (state === "connected") stopRepair(peerId);
    else if (offered.has(peerId) && BROKEN_STATES.includes(state)) scheduleRepair(peerId);
  };

  // Creates connections only for participants we are not connected to yet.
  const addPeers = (peerIds, selfId) => {
    peerIds.forEach((peerId) => {
      if (peerId === selfId || peers.has(peerId)) return;
      const pc = createPeerConnection(peerId, {
        iceServers,
        sendSignal,
        onRemoteStream,
        onStateChange: handleStateChange,
      });
      addLocalTracks(pc, getOutgoingTracks(), getPlaceholder());
      peers.set(peerId, pc);
    });
  };

  const offerTo = (peerIds) => {
    peerIds.forEach((peerId) => {
      const pc = peers.get(peerId);
      if (!pc) return;
      offered.add(peerId);
      sendOffer(pc, peerId, sendSignal);
    });
  };

  // Swaps the outgoing stream (null = black/silent) and stops the previous one.
  const setLocalStream = (stream) => {
    const previous = localStream;
    localStream = stream;
    if (peers.size > 0) {
      const tracks = getOutgoingTracks();
      peers.forEach((pc) => replaceLocalTracks(pc, tracks));
    }
    if (previous !== stream) stopStream(previous);
  };

  const handleSignal = (fromId, rawMessage) => {
    const pc = peers.get(fromId);
    if (!pc) {
      console.warn("Ignoring signal from unknown peer:", fromId);
      return;
    }
    try {
      applyRemoteSignal(pc, fromId, JSON.parse(rawMessage), sendSignal);
    } catch (e) {
      console.log("Malformed signal:", e);
    }
  };

  const removePeer = (peerId) => {
    stopRepair(peerId);
    offered.delete(peerId);
    peers.get(peerId)?.close();
    peers.delete(peerId);
  };

  const closeAll = () => {
    [...peers.keys()].forEach(removePeer);
  };

  const dispose = () => {
    closeAll();
    stopStream(localStream);
    stopStream(placeholder);
    localStream = null;
    placeholder = null;
  };

  return {
    setIceServers,
    setLocalStream,
    addPeers,
    offerTo,
    handleSignal,
    removePeer,
    closeAll,
    dispose,
  };
};
