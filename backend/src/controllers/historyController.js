import httpStatus from "http-status";
import { getMeetingHistory } from "../services/meetingHistory.js";

// Runs behind requireAuth, which sets req.user. Rows are written by socket/callSessionRecorder.js.

const getUserHistory = async (req, res) => {
  try {
    return res.json(await getMeetingHistory(req.user.username));
  } catch (err) {
    console.error("Fetching history failed:", err);
    return res
      .status(httpStatus.INTERNAL_SERVER_ERROR)
      .json({ message: "Something went wrong" });
  }
};

export { getUserHistory };
