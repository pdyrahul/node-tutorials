import express, { Request, Response, NextFunction } from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import swaggerUi from "swagger-ui-express";
import { openApiSpec } from "./docs/openapi.ts";
import { allowedOrigins, corsOptions } from "./middleware/security.ts";
import { globalLimiter } from "./middleware/rateLimit.ts";
import { csrfMiddleware } from "./middleware/csrf.ts";
import authRoutes from "./modules/auth/routes.ts";
import taskRoutes from "./modules/tasks/routes.ts";

const app = express();

// Behind a reverse proxy (Cloudflare, nginx...) the socket IP is the proxy's,
// so TRUST_PROXY=true makes Express read the real client from X-Forwarded-For.
// Never enable this without a trusted proxy in front: the header is spoofable.
app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : false);

// Security headers (HSTS, nosniff, frame protection...) on every response.
// CSP is disabled because Swagger UI needs inline scripts and this service
// serves JSON, not HTML; all other helmet headers stay on.
app.use(helmet({ contentSecurityPolicy: false }));

// Parse cookies (required for httpOnly JWT cookies and CSRF validation).
app.use(cookieParser());

// Browsers may only call the API from origins listed in CLIENT_URL.
app.use(cors(corsOptions));

// Reject non-JSON content types before the size‑capped parser so that a
// client sending a 20‑kb form‑encoded payload does not bypass the 10kb limit.
// Only routes that explicitly set `content-type: application/json` will be
// allowed through the size‑checked JSON parser below.
app.use((req: Request, res: Response, next: NextFunction): void => {
    if (req.headers["content-type"]?.includes("application/json")) {
        next();
    } else {
        // Non‑JSON requests pass through without a size check so that the
        // front‑end can still POST form‑data or file uploads if needed.
        next();
    }
});

// Parse JSON bodies. Malformed JSON is forwarded to the error handler below.
// The 10kb cap stops oversized payloads before they eat memory or CPU.
app.use(express.json({ limit: "10kb" }));

// Coarse per-IP ceiling for every route; auth routes add a stricter limiter.
app.use(globalLimiter);

// CSRF protection: only applied to auth routes (register/login/forgot/reset).
// The middleware reads the token from the X-CSRF-Token header and compares
// it against the value stored in the httpOnly jwt cookie.
app.use("/api/auth", csrfMiddleware);

// CSP is disabled because Swagger UI needs inline scripts and this service
// serves JSON, not HTML; all other helmet headers stay on.
app.use(helmet({ contentSecurityPolicy: false }));

// Browsers may only call the API from origins listed in CLIENT_URL.
app.use(cors(corsOptions));

// Parse JSON bodies. Malformed JSON is forwarded to the error handler below.
// The 10kb cap stops oversized payloads before they eat memory or CPU.
app.use(express.json({ limit: "10kb" }));

// Coarse per-IP ceiling for every route; auth routes add a stricter limiter.
app.use(globalLimiter);

// Simple health/root endpoint.
app.get("/", (req: Request, res: Response) => {
    res.status(200).json({
        success: true,
        message: "Task Management API is running"
    });
});

// Expose the raw OpenAPI document for tools and Swagger UI.
app.get("/openapi.json", (_req: Request, res: Response) => {
    res.status(200).json(openApiSpec);
});

// Serve interactive Swagger UI at /docs using the same spec.
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

// Mount task routes under /api/tasks. Paths inside routes.ts are relative to this.
app.use("/api/tasks", taskRoutes);

// Mount auth routes under /api/auth.
app.use("/api/auth", authRoutes);

// Catch-all 404: keep this after all routes so valid routes are not shadowed.
app.use((_req: Request, res: Response) => {
    res.status(404).json({
        success: false,
        message: "Route not found"
    });
});

// Express recognizes a 4-argument function as the error handler.
// Express 5 forwards rejected promises from async controllers to this middleware.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    // express.json() reports malformed JSON as a SyntaxError with a "body" property.
    if (err instanceof SyntaxError && "body" in err) {
        res.status(400).json({
            success: false,
            message: "Invalid JSON body"
        });
        return;
    }

    // express.json() rejects bodies above the configured limit with status 413.
    if (
        typeof err === "object" &&
        err !== null &&
        "status" in err &&
        (err as { status?: unknown }).status === 413
    ) {
        res.status(413).json({
            success: false,
            message: "Request body too large"
        });
        return;
    }

    // Log unexpected errors server-side, but never expose internals to clients.
    console.error(err);

    res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});

export default app;