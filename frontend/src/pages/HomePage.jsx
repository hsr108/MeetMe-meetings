import { useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar.jsx";
import JoinByCodeForm from "../features/home/JoinByCodeForm.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { ROUTES, meetingPath } from "../config/routes.js";
import { MAX_PEOPLE_PER_ROOM } from "../features/meeting/constants.js";
import "../styles/landing_page.css";
import "../features/home/styles/home.css";

// Logged-in home (/home). The server adds the call to the history once the user is in the room.
function HomePage() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  return (
    <div className="Landing-Page-Container">
      <Navbar />
      <div className="home-hero">
        <h1>
          Easily Join and create video calls and meetings
        </h1>
        <p className="home-subtitle">
          {currentUser ? `Welcome back, ${currentUser.name}. ` : ""}
          Enter a meeting code to join, or start your own. Up to {MAX_PEOPLE_PER_ROOM} people can join a call.
        </p>
        <JoinByCodeForm onJoin={(meetingCode) => navigate(meetingPath(meetingCode))} />
        <button
          type="button"
          className="home-new-meeting"
          onClick={() => navigate(ROUTES.start)}
        >
          Start a new meeting
        </button>
      </div>
    </div>
  );
}

export default HomePage;
