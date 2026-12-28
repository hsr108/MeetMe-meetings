import layout from "../styles/meetingLayout.module.css";
import { MAX_PEOPLE_PER_ROOM } from "../constants.js";

// Covers the video area while useSignaling keeps retrying to join.
function RoomFullNotice() {
  return (
    <div className={layout.roomFull} role="alert">
      <h2>This room is full</h2>
      <p>
        A meeting can have up to {MAX_PEOPLE_PER_ROOM} people. You will join automatically when
        someone leaves.
      </p>
    </div>
  );
}

export default RoomFullNotice;
