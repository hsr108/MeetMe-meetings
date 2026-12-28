import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import { checkMeeting } from "../../api/meetingApi.js";
import { ROUTES } from "../../config/routes.js";
import { DEFAULT_DISPLAY_NAME, getGuestName } from "../../utils/sessionPreferences.js";
import { MAX_PEOPLE_PER_ROOM } from "../meeting/constants.js";
import {
  MIN_MEETING_PASSWORD_LENGTH,
  createMeetingCode,
  formatMeetingCode,
  isValidMeetingCode,
  normalizeMeetingCode,
} from "./meetingCode.js";

const REJECTION_MESSAGES = {
  "wrong-password": "That password is not right for this meeting.",
  "not-started": "This meeting does not exist. Check the code with the person who invited you.",
  "code-in-use": "A meeting with this ID is already running. Choose another ID.",
  "too-many-attempts": "Too many wrong passwords. Try again in 15 minutes.",
  unavailable: "Could not reach the server. Try again.",
};

const savedGuestName = () => {
  const name = getGuestName();
  return name === DEFAULT_DISPLAY_NAME ? "" : name;
};

// Right half of the lobby. Whoever starts a meeting chooses its ID and password; others must
// enter them. onJoin runs only after the server has accepted both.
function JoinMeetingForm({ fixedCode, isStarting, rejection, onJoin }) {
  const navigate = useNavigate();
  const { currentUser, isAuthReady } = useAuth();
  const [codeInput, setCodeInput] = useState(() =>
    isStarting ? formatMeetingCode(createMeetingCode()) : ""
  );
  const [isChecking, setIsChecking] = useState(false);
  const [guestName, setGuestName] = useState(savedGuestName);
  const [password, setPassword] = useState(rejection?.password ?? "");
  const [error, setError] = useState(REJECTION_MESSAGES[rejection?.reason] ?? "");

  const submit = async () => {
    if (isChecking) return;
    if (!isValidMeetingCode(fixedCode ?? codeInput)) {
      return setError("Use 3 letters, 3 numbers and 3 letters, like abc-123-xyz");
    }
    // Phone keyboards like to add a space at the end.
    const trimmed = password.trim();
    if (trimmed.length < MIN_MEETING_PASSWORD_LENGTH) {
      return setError(`The password has at least ${MIN_MEETING_PASSWORD_LENGTH} characters`);
    }
    const code = normalizeMeetingCode(fixedCode ?? codeInput);
    const access = { password: trimmed, create: isStarting };
    setIsChecking(true);
    setError("");
    const problem = await checkMeeting(code, access);
    setIsChecking(false);
    if (problem) return setError(REJECTION_MESSAGES[problem]);
    onJoin({ code, ...access, guestName: guestName.trim() });
  };

  const editing = (setValue) => (event) => {
    setValue(event.target.value);
    setError("");
  };

  return (
    <div className="join-controls-section">
      <form
        className="join-controls-card"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <h2>{isStarting ? "Start a meeting" : "Join a meeting"}</h2>
        <p className="join-subtitle">
          {isStarting
            ? `Keep this ID or type your own, then share it with the password. Up to ${MAX_PEOPLE_PER_ROOM} people can join.`
            : "Ask the person who started the meeting for the password."}
        </p>

        {fixedCode ? (
          <p className="join-fixed-code">
            Meeting ID <strong>{formatMeetingCode(fixedCode)}</strong>
          </p>
        ) : (
          <div className="join-meeting-input-group">
            <label htmlFor="meeting-code">Meeting ID</label>
            <div className="join-code-row">
              <input
                id="meeting-code"
                placeholder="e.g. abc-123-xyz"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                value={codeInput}
                onChange={editing(setCodeInput)}
              />
              {isStarting && (
                <button
                  type="button"
                  onClick={() => {
                    setCodeInput(formatMeetingCode(createMeetingCode()));
                    setError("");
                  }}
                >
                  New random ID
                </button>
              )}
            </div>
          </div>
        )}

        <div className="join-meeting-input-group">
          <label htmlFor="meeting-password">Meeting password</label>
          {/* Plain text: it is meant to be shared, and must not be saved as the site login. */}
          <input
            id="meeting-password"
            maxLength={100}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            value={password}
            onChange={editing(setPassword)}
          />
        </div>

        {isAuthReady && !currentUser && (
          <div className="join-meeting-input-group">
            <label htmlFor="guest-name">Your name (optional)</label>
            <input
              id="guest-name"
              maxLength={100}
              autoComplete="name"
              placeholder={DEFAULT_DISPLAY_NAME}
              value={guestName}
              onChange={editing(setGuestName)}
            />
          </div>
        )}

        {error && (
          <p className="join-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="join-meeting-btn" disabled={isChecking}>
          {isChecking ? "Checking…" : isStarting ? "Start meeting" : "Join meeting"}
        </button>

        {!fixedCode && !isStarting && (
          <button
            type="button"
            className="join-secondary-btn"
            onClick={() => navigate(ROUTES.start)}
          >
            Start a new meeting
          </button>
        )}
      </form>
    </div>
  );
}

export default JoinMeetingForm;
