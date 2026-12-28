import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { checkMeeting } from "../api/meetingApi.js";
import { isValidMeetingCode, normalizeMeetingCode } from "../features/join/meetingCode.js";
import { clearMeetingAccess, getMeetingAccess } from "../utils/sessionPreferences.js";
import JoinMeetingPage from "../pages/JoinMeetingPage.jsx";
import MeetingMissingPage from "../pages/MeetingMissingPage.jsx";
import VideoMeetPage from "../pages/VideoMeetPage.jsx";
import NotFoundPage from "../pages/NotFoundPage.jsx";

// Opening a meeting link: ask the server if the meeting is running, then show the lobby, and
// enter the call only with a password the server accepted.
function MeetingGate({ meetingCode }) {
  // checking | missing | unavailable | lobby | call. A refresh during a call goes straight back.
  const [stage, setStage] = useState(() => (getMeetingAccess(meetingCode) ? "call" : "checking"));
  const [rejection, setRejection] = useState(null); // { reason, password }

  useEffect(() => {
    if (stage !== "checking") return undefined;
    let cancelled = false;
    checkMeeting(meetingCode).then((problem) => {
      if (cancelled) return;
      if (problem === "unavailable") setStage("unavailable");
      else setStage(problem ? "missing" : "lobby");
    });
    return () => {
      cancelled = true;
    };
  }, [stage, meetingCode]);

  // Rare: the meeting ended or changed between the lobby's check and joining.
  const handleRejected = (reason) => {
    setRejection({ reason, password: getMeetingAccess(meetingCode)?.password });
    clearMeetingAccess(meetingCode);
    setStage(reason === "not-started" ? "missing" : "lobby");
  };

  if (stage === "call") return <VideoMeetPage onRejected={handleRejected} />;
  if (stage === "checking") return <p className="meeting-checking">Checking the meeting…</p>;
  if (stage === "lobby") {
    return (
      <JoinMeetingPage
        meetingCode={meetingCode}
        rejection={rejection}
        onReady={() => setStage("call")}
      />
    );
  }
  return (
    <MeetingMissingPage
      meetingCode={meetingCode}
      isServerDown={stage === "unavailable"}
      onRetry={() => setStage("checking")}
    />
  );
}

// "/:url" catches every single-segment address, so only real meeting codes
// (3 letters, 3 digits, 3 letters) open a call; anything else is a 404.
function MeetingRoute() {
  const { url } = useParams();
  if (!isValidMeetingCode(url ?? "")) return <NotFoundPage />;
  const meetingCode = normalizeMeetingCode(url);
  return <MeetingGate key={meetingCode} meetingCode={meetingCode} />;
}

export default MeetingRoute;
