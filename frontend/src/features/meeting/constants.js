// Used only when GET /ice-servers fails. TURN servers are configured on the backend.
export const FALLBACK_ICE_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }];

// The server enforces this limit; keep in sync with backend/src/socket/roomStore.js.
export const MAX_PEOPLE_PER_ROOM = 4;

export const QUICK_EMOJIS = ["😀", "😂", "❤️", "👍", "🎉", "🔥"];

export const DRAWER_EMOJIS = [
  "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇", "🙂", "🙃", "😉", "😌",
  "😍", "🥰", "😘", "😗", "😙", "😚", "😋", "😛", "😝", "😜", "🤪", "🤨", "🧐", "😎",
  "🥸", "🤩", "🥳", "😏", "😒", "😞", "😔", "😟", "😕", "🙁", "😣", "😖", "😫", "😩",
  "🥺", "😢", "😭", "😤", "😠", "😡", "🤬", "🤯", "😳", "🥵", "🥶", "😱", "🤔", "🫣",
  "🤭", "🤫", "🤥", "😐", "😑", "😬", "❤️", "💖", "💙", "💚", "💛", "💜", "🧡", "🖤",
  "🤍", "💔", "👍", "👎", "👊", "✊", "✌️", "👌", "👋", "💪", "🙏", "👏", "🙌", "🎈",
  "🎉", "✨", "🔥", "🚀", "💯", "👀",
];
