import { useState } from "react";
import { isValidMeetingCode, normalizeMeetingCode } from "../join/meetingCode.js";

// Meeting-code input + Join button. onJoin receives the normalized code (e.g. "abc123xyz").
function JoinByCodeForm({ onJoin }) {
  const [meetingCode, setMeetingCode] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isValidMeetingCode(meetingCode)) {
      setError("Enter valid meeting code");
      return;
    }
    onJoin(normalizeMeetingCode(meetingCode));
  };

  return (
    <>
      <form className="home-join-form" onSubmit={handleSubmit}>
        <input
          aria-label="Meeting code"
          placeholder="Meeting code, e.g. abc-123-xyz"
          value={meetingCode}
          onChange={(e) => {
            setMeetingCode(e.target.value);
            if (error) setError("");
          }}
        />
        <button type="submit" disabled={!meetingCode.trim()}>
          Join
        </button>
      </form>
      <p className="home-join-error">{error}</p>
    </>
  );
}

export default JoinByCodeForm;
