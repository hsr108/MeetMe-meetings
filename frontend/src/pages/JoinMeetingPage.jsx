import { useNavigate } from "react-router-dom";
import { meetingPath } from "../config/routes.js";
import {
  saveGuestName,
  saveInitialMediaPreferences,
  saveMeetingAccess,
} from "../utils/sessionPreferences.js";
import { useDisplayName } from "../hooks/useDisplayName.js";
import { useMediaPreview } from "../features/join/useMediaPreview.js";
import JoinVideoPreview from "../features/join/JoinVideoPreview.jsx";
import JoinMeetingForm from "../features/join/JoinMeetingForm.jsx";
import "../features/join/styles/joinLayout.css";
import "../features/join/styles/joinPreview.css";
import "../features/join/styles/joinControls.css";

// Lobby, shown at /join (asks for a code), /start and at a meeting link (meetingCode is fixed).
function JoinMeetingPage({ meetingCode, isStarting = false, rejection, onReady }) {
  const navigate = useNavigate();
  const preview = useMediaPreview();
  const displayName = useDisplayName();

  // Called once the server has accepted the code and password.
  const handleJoin = ({ code, password, create, guestName }) => {
    // VideoMeetPage reads these and re-acquires the devices itself.
    if (guestName) saveGuestName(guestName);
    saveMeetingAccess(code, { password, create });
    saveInitialMediaPreferences({ video: preview.videoOn, audio: preview.audioOn });
    preview.stopPreview();
    if (onReady) onReady();
    else navigate(meetingPath(code));
  };

  return (
    <div className="join-page">
      <div className="join-container">
        <JoinVideoPreview preview={preview} initial={displayName.charAt(0)} />
        <JoinMeetingForm
          fixedCode={meetingCode}
          isStarting={isStarting}
          rejection={rejection}
          onJoin={handleJoin}
        />
      </div>
    </div>
  );
}

export default JoinMeetingPage;
