// Security-related middleware config: CORS.
// Helmet is wired in app.ts directly because it needs no per-request config.
import type { Request } from "express";
import type { CorsOptions } from "cors";

// CLIENT_URL holds the allowed frontend origin(s), e.g. "http://localhost:3000".
// Separate multiple origins with a comma. Unset means no cross-origin access.
<<<<<<< HEAD
=======

// Parse CLIENT_URL for each CORS decision so environment changes and test setup
// take effect before the middleware handles a request.
>>>>>>> 67b3f0ac78213d0a00fd85b0c3efd72b3b19f9c9
export function parseAllowedOrigins(raw: string | undefined): string[] {
    if (!raw) {
        return [];
    }

    return raw
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);
}

<<<<<<< HEAD
// cors() accepts a per-request callback (options delegate), so the origin
// list is read from the environment at request time, not at module load.
// This keeps tests and dev workflows simple: change CLIENT_URL, no restart.
export function corsOptionsDelegate(
    _req: Request,
    callback: (err: Error | null, options?: CorsOptions) => void
): void {
    callback(null, {
        // Only origins listed in CLIENT_URL may call the API from a browser.
        origin: parseAllowedOrigins(process.env.CLIENT_URL),
        methods: ["GET", "POST", "PATCH", "DELETE"],
        // Bearer tokens travel in the Authorization header, never cookies,
        // so cross-origin requests do not need credentials support.
        credentials: false
    });
}
=======
// cors() options – origin is checked against the current environment value;
// credentials false because
// auth uses Bearer tokens in the Authorization header, not cookies (until
// httpOnly cookies are set on login, at which point the browser sends them
// automatically for same‑origin requests).
export const corsOptions = {
    origin: (
        origin: string | undefined,
        callback: (error: Error | null, allow?: boolean) => void
    ): void => {
        if (!origin) {
            callback(null, true);
            return;
        }

        callback(null, parseAllowedOrigins(process.env.CLIENT_URL).includes(origin));
    },
    methods: ["GET", "POST", "PATCH", "DELETE"],
    credentials: false
};
>>>>>>> 67b3f0ac78213d0a00fd85b0c3efd72b3b19f9c9
