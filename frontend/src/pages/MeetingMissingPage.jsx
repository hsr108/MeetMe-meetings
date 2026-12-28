import { Link } from "react-router-dom";
import Navbar from "../components/Navbar.jsx";
import { ROUTES } from "../config/routes.js";
import { formatMeetingCode } from "../features/join/meetingCode.js";
import "../styles/landing_page.css";
import "../styles/notFound.css";

// A valid-looking link without a running meeting, or the server could not be asked.
function MeetingMissingPage({ meetingCode, isServerDown, onRetry }) {
  return (
    <div className="Landing-Page-Container">
      <Navbar />
      <main className="not-found">
        <h1>{isServerDown ? "Could not reach the server" : "This meeting does not exist"}</h1>
        <p className="not-found-text">
          {isServerDown
            ? "Check your internet connection and try again."
            : "It has not started, has already ended, or the ID is wrong. Your ID:"}
          {!isServerDown && <code> {formatMeetingCode(meetingCode)}</code>}
        </p>
        <button type="button" className="not-found-btn" onClick={onRetry}>
          Check again
        </button>
        <Link className="not-found-link" to={ROUTES.join}>
          Enter another meeting ID
        </Link>
      </main>
    </div>
  );
}

export default MeetingMissingPage;
