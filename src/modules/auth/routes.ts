import { Router } from "express";
import { requireAuth } from "../../middleware/auth.ts";
import { authLimiter, sessionLimiter } from "../../middleware/rateLimit.ts";
import { authController } from "./controller.ts";

const router = Router();

// Credential-sensitive routes share a strict per-IP limiter because
// hammering them (password guessing, email bombing) is the realistic attack.
// POST /api/auth/register - create a new user account.
router.post("/register", authLimiter, authController.register);

// POST /api/auth/login - verify credentials and return a JWT access token.
router.post("/login", authLimiter, authController.login);

// POST /api/auth/refresh - rotate the refresh cookie and issue a new access token.
router.post("/refresh", sessionLimiter, authController.refresh);

// POST /api/auth/logout - revoke the refresh token and clear the cookie.
router.post("/logout", sessionLimiter, authController.logout);

// POST /api/auth/forgot-password - request a password reset email.
router.post("/forgot-password", authLimiter, authController.forgotPassword);

// POST /api/auth/reset-password - set a new password using a reset token.
router.post("/reset-password", authLimiter, authController.resetPassword);

// GET /api/auth/me - return the user identified by the Bearer token.
router.get("/me", requireAuth, authController.getCurrentUser);

export default router;