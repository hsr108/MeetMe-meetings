// sessionStorage hand-off between the lobby and the meeting page.
const KEYS = {
  guestName: "guestName",
  initialVideo: "initialVideo",
  initialAudio: "initialAudio",
};

export const DEFAULT_DISPLAY_NAME = "Guest";

export const getGuestName = () => sessionStorage.getItem(KEYS.guestName) || DEFAULT_DISPLAY_NAME;

export const saveGuestName = (name) => sessionStorage.setItem(KEYS.guestName, name);

// { password, create } for one meeting, kept for this tab so a refresh or reconnect rejoins.
const accessKey = (meetingCode) => `meetingAccess:${meetingCode}`;

export const getMeetingAccess = (meetingCode) =>
  JSON.parse(sessionStorage.getItem(accessKey(meetingCode)));

export const saveMeetingAccess = (meetingCode, access) =>
  sessionStorage.setItem(accessKey(meetingCode), JSON.stringify(access));

export const clearMeetingAccess = (meetingCode) =>
  sessionStorage.removeItem(accessKey(meetingCode));

export const saveInitialMediaPreferences = ({ video, audio }) => {
  sessionStorage.setItem(KEYS.initialVideo, video ? "true" : "false");
  sessionStorage.setItem(KEYS.initialAudio, audio ? "true" : "false");
};

// Missing preference means "on" (e.g. when the meeting URL is opened directly).
export const getInitialMediaPreferences = () => ({
  video: sessionStorage.getItem(KEYS.initialVideo) !== "false",
  audio: sessionStorage.getItem(KEYS.initialAudio) !== "false",
});
