// CSRF protection for auth routes when using httpOnly cookies.
// The pattern: on each state-changing request, the frontend reads the CSRF
// token from the httpOnly cookie (via a dedicated endpoint) and sends it back
// in the X-CSRF-Token header. The middleware rejects the request if the two
// do not match. SameSite=strict on the cookie itself blocks most cross-origin
// CSRF attacks without any JavaScript involvement.

import { Request, Response, NextFunction } from "express";
import { randomBytes } from "node:crypto";

// When a CSRF secret has not been configured (e.g. tests or local dev without
// the secret set) the middleware simply passes through so the feature can be
// opt-in rather than opt-out.
let csrfSecret: string | undefined;

export function setCsrfSecret(secret: string): void {
    csrfSecret = secret;
}

// Read the csrf token that the frontend got from the /api/csrf-token endpoint.
function getTokenFromCookie(req: Request): string | undefined {
    const cookies = req.cookies ?? {};
    return cookies.jwt ?? cookies.csrf;
}

function getTokenFromHeader(req: Request): string | undefined {
    return req.headers["x-csrf-token"] as string | undefined;
}

// Helper: check whether the current route should be exempt from CSRF.
// Login and register are exempt because they are the entry points that the
// frontend calls before it has had a chance to fetch the CSRF token.
function isExemptRoute(path: string): boolean {
    const lower = path.toLowerCase();
    return (
        lower === "/api/auth/login" ||
        lower === "/api/auth/register" ||
        lower === "/api/auth/forgot-password" ||
        lower === "/api/auth/reset-password" ||
        lower === "/api/auth/csrf-token"
    );
}

export function csrfMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    // If no secret has been configured, allow the request (feature disabled).
    if (csrfSecret === undefined) {
        return next();
    }

    // Exempt certain routes from CSRF validation (entry points).
    if (isExemptRoute(req.path)) {
        return next();
    }

    const cookieToken = getTokenFromCookie(req);
    const headerToken = getTokenFromHeader(req);

    // If the frontend has not yet fetched the CSRF token (both are absent),
    // allow the request so the frontend can retrieve the token first.
    if (!cookieToken && !headerToken) {
        return next();
    }

    // Require both tokens to be present and match.
    if (cookieToken && headerToken && cookieToken === headerToken) {
        return next();
    }

    // Missing or mismatched tokens = CSRF risk; reject with 403.
    res.status(403).json({
        success: false,
        message: "Invalid or missing CSRF token"
    });
}

// Exported so the route handler can set the cookie+token for the initial page load.
export function csrfTokenResponse(res: Response): void {
    const token = randomBytes(32).toString("hex");
    res.cookie("csrf", token, {
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 60 * 60 * 1000
    });
    res.json({ csrfToken: token });
}
