// Helpers for a single RTCPeerConnection. `sendSignal(peerId, payload)` relays via the server.

export const createPeerConnection = (peerId, { iceServers, sendSignal, onRemoteStream, onStateChange }) => {
  const pc = new RTCPeerConnection({ iceServers });
  pc.onicecandidate = (event) => {
    if (event.candidate) sendSignal(peerId, { ice: event.candidate });
  };
  pc.ontrack = (event) => onRemoteStream(peerId, event.streams[0]);
  pc.onconnectionstatechange = () => onStateChange(peerId);
  return pc;
};

// Adding every track to one stream makes the remote side receive a single audio+video stream.
export const addLocalTracks = (pc, tracks, stream) => {
  tracks.forEach((track) => pc.addTrack(track, stream));
};

// Swaps the sent tracks in place (matched by kind), without a new offer/answer round.
export const replaceLocalTracks = (pc, tracks) => {
  pc.getSenders().forEach((sender) => {
    const track = tracks.find(({ kind }) => kind === sender.track?.kind);
    if (!track || track === sender.track) return;
    sender.replaceTrack(track).catch((e) => console.log("Replacing track failed:", e));
  });
};

// `options` can be { iceRestart: true } to look for a new network path on a broken connection.
export const sendOffer = async (pc, peerId, sendSignal, options) => {
  try {
    const description = await pc.createOffer(options);
    await pc.setLocalDescription(description);
    sendSignal(peerId, { sdp: pc.localDescription });
  } catch (e) {
    console.log("Creating offer failed:", e);
  }
};

const applySessionDescription = async (pc, peerId, sdp, sendSignal) => {
  try {
    await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    if (sdp.type !== "offer") return;
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    sendSignal(peerId, { sdp: pc.localDescription });
  } catch (e) {
    console.log("Applying remote description failed:", e);
  }
};

// signal is { sdp } (offer/answer) or { ice } (candidate).
export const applyRemoteSignal = (pc, peerId, signal, sendSignal) => {
  if (signal.sdp) applySessionDescription(pc, peerId, signal.sdp, sendSignal);
  if (signal.ice) {
    pc.addIceCandidate(new RTCIceCandidate(signal.ice)).catch((e) =>
      console.log("Adding ICE candidate failed:", e)
    );
  }
};
