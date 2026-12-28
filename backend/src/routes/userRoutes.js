import { Router } from "express";
import { getUserHistory } from "../controllers/historyController.js";
import { Signup, Login, Logout } from "../controllers/authController.js";
import requireAuth from "../middleware/requireAuth.js";

// Mounted at /users
const router = Router();

router.post("/signup", Signup);
router.post("/login", Login);
router.get("/logout", Logout);
router.get("/get_all_activity", requireAuth, getUserHistory);

export default router;
