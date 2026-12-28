import { usersClient } from "./apiClient.js";

export const fetchMeetingHistory = async () => (await usersClient.get("/get_all_activity")).data;
