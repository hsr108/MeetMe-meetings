import { CallSession } from "../models/CallSession.js";
import { Meeting } from "../models/Meeting.js";
import { isDatabaseConnected } from "../db/connectDatabase.js";

// One history row per user and call. The upsert also keeps a page refresh from adding another.
const addHistoryRow = (username, meetingCode, sessionId) =>
  Meeting.updateOne(
    { user_id: username, sessionId },
    { $setOnInsert: { meetingCode, date: new Date() } },
    { upsert: true }
  );

// Database side effects of the signaling server. Failures are logged, never thrown,
// so a database problem can't break an ongoing call.
export const createCallSessionRecorder = () => {
  const safely = (label, task) => async (...args) => {
    if (!isDatabaseConnected()) return;
    try {
      await task(...args);
    } catch (err) {
      console.error(`${label} failed:`, err.message);
    }
  };

  const onParticipantJoined = safely(
    "Recording call participant",
    async ({ sessionId, roomId, name, username }) => {
      await CallSession.updateOne(
        { _id: sessionId },
        {
          $setOnInsert: { meetingCode: roomId, startedAt: new Date() },
          $addToSet: { participants: { name, username } },
        },
        { upsert: true }
      );
      if (username) await addHistoryRow(username, roomId, sessionId);
    }
  );

  const onSessionEnded = safely("Closing call session", (sessionId) =>
    CallSession.updateOne({ _id: sessionId }, { $set: { endedAt: new Date() } })
  );

  return { onParticipantJoined, onSessionEnded };
};
