import {
  isMediaCaptureSupported,
  getMediaUnsupportedMessage,
} from "./mediaSupport.js";

export const stopStream = (stream) => {
  stream?.getTracks().forEach((track) => track.stop());
};

// Disabled silent audio track, used as a placeholder so peers always have a sender.
const createSilentAudioTrack = () => {
  const ctx = new AudioContext();
  const oscillator = ctx.createOscillator();
  const destination = oscillator.connect(ctx.createMediaStreamDestination());
  oscillator.start();
  ctx.resume();
  const [track] = destination.stream.getAudioTracks();
  return Object.assign(track, { enabled: false });
};

const createBlackVideoTrack = ({ width = 640, height = 480 } = {}) => {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d");
  const paint = () => context.fillRect(0, 0, width, height);
  paint();
  const [track] = canvas.captureStream().getVideoTracks();
  // An unchanged canvas sends no frames, which would leave peers looking at the last camera image.
  const timer = setInterval(() => {
    if (track.readyState === "ended") clearInterval(timer);
    else paint();
  }, 1000);
  return track;
};

export const createBlackSilenceStream = () =>
  new MediaStream([createBlackVideoTrack(), createSilentAudioTrack()]);

// Opens the browser's screen/window/tab picker. Must be called straight from a click handler:
// browsers (Firefox strictly) only allow it during a user gesture. Tab/system audio is asked
// for too; browsers that can't capture it reject the constraint, so retry with video only.
// restrictOwnAudio leaves this call's own sound out, so the others don't hear themselves.
export const requestDisplayStream = async () => {
  try {
    return await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: { restrictOwnAudio: true },
    });
  } catch (err) {
    if (err.name === "TypeError" || err.name === "NotSupportedError") {
      return navigator.mediaDevices.getDisplayMedia({ video: true });
    }
    throw err; // e.g. NotAllowedError when the user cancels the picker
  }
};

// Sends the screen with one audio track that mixes the screen's own sound (if the user chose to
// share it) and the microphone. The mic can come and go without touching the peer connections.
export const createScreenShare = (display) => {
  const context = new AudioContext();
  const output = context.createMediaStreamDestination();
  if (display.getAudioTracks().length > 0) {
    context.createMediaStreamSource(display).connect(output);
  }
  context.resume();
  let mic = null;
  let micNode = null;

  const setMic = (stream) => {
    micNode?.disconnect();
    stopStream(mic);
    mic = stream;
    micNode = stream && context.createMediaStreamSource(stream);
    micNode?.connect(output);
  };

  const stop = () => {
    setMic(null);
    stopStream(display);
    context.close();
  };

  const stream = new MediaStream([...display.getVideoTracks(), ...output.stream.getAudioTracks()]);
  return { stream, setMic, stop };
};

const RETRY_DELAY_MS = 500;

// Opens the wanted devices. When that fails as a whole (one is missing, busy or not allowed, or
// a phone has not released it yet), tries each alone so a camera problem never costs the mic.
// Returns { stream, errors }: stream is null if nothing opened, errors is { [kind]: Error }.
export const openUserMedia = async (wanted) => {
  const kinds = ["video", "audio"].filter((kind) => wanted[kind]);
  const errors = {};
  if (!isMediaCaptureSupported()) {
    kinds.forEach((kind) => (errors[kind] = new Error(getMediaUnsupportedMessage())));
    return { stream: null, errors };
  }
  try {
    const all = Object.fromEntries(kinds.map((kind) => [kind, true]));
    return { stream: await navigator.mediaDevices.getUserMedia(all), errors };
  } catch (e) {
    console.log("Opening camera/microphone failed, trying one by one:", e.name, e.message);
  }
  await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  const tracks = [];
  for (const kind of kinds) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ [kind]: true });
      tracks.push(...stream.getTracks());
    } catch (e) {
      errors[kind] = e;
    }
  }
  return { stream: tracks.length > 0 ? new MediaStream(tracks) : null, errors };
};
