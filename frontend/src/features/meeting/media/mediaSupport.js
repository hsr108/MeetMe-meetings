// Browsers only expose navigator.mediaDevices on secure origins: https:// or localhost.
// Opening the dev server as http://<LAN-IP>:5173 from another device leaves it undefined.
export const isMediaCaptureSupported = () =>
  typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

export const isScreenShareSupported = () =>
  typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getDisplayMedia);

export const getMediaUnsupportedMessage = () =>
  window.isSecureContext
    ? "This browser does not support camera and microphone access."
    : "Camera and microphone need a secure connection. Open this page over https://.";

const DEVICE_NAMES = { audio: "microphone", video: "camera" };

// Explains a failed getUserMedia for one device ("audio" | "video").
export const getMediaErrorMessage = (kind, error) => {
  const device = DEVICE_NAMES[kind];
  if (error.name === "NotAllowedError") {
    return `Your browser blocked the ${device}. Allow it in the site settings, then turn it on again.`;
  }
  if (error.name === "NotReadableError" || error.name === "AbortError") {
    return `The ${device} could not start. Close other apps that use it, then turn it on again.`;
  }
  if (error.name === "NotFoundError") return `No ${device} was found.`;
  return `The ${device} is off: ${error.message}`;
};
