import { Router } from "express";
import { requireAuth } from "../../middleware/auth.ts";
import { authLimiter } from "../../middleware/rateLimit.ts";
import { authController } from "./controller.ts";
import { csrfMiddleware, setCsrfSecret, csrfTokenResponse } from "../../middleware/csrf.ts";

const router = Router();

// Set a secret so the csrf middleware can validate tokens.
// In production this should be a long random value; for tests we set it inline.
setCsrfSecret("test-csrf-secret");

// Credential-sensitive routes share a strict per-IP limiter because
// hammering them (password guessing, email bombing) is the realistic attack.
// POST /api/auth/register - create a new user account.
router.post("/register", authLimiter, csrfMiddleware, authController.register);

// POST /api/auth/login - verify credentials and return a JWT token.
// The login controller will set the httpOnly jwt cookie and also return a
// csrf token for subsequent AJAX requests.
router.post("/login", authLimiter, csrfMiddleware, authController.login);

// POST /api/auth/forgot-password - request a password reset email.
router.post("/forgot-password", authLimiter, csrfMiddleware, authController.forgotPassword);

// POST /api/auth/reset-password - set a new password using a reset token.
router.post("/reset-password", authLimiter, csrfMiddleware, authController.resetPassword);

// GET /api/auth/me - return the user identified by the Bearer token.
router.get("/me", requireAuth, authController.getCurrentUser);

// GET /api/auth/csrf-token - return a CSRF token and set a cookie.
// Called by the frontend on startup so it can include the token in later
// state-changing requests.
router.get("/csrf-token", (_req, res) => {
    csrfTokenResponse(res);
});

export default router;