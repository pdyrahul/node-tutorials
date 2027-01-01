// Security-related middleware config: CORS.
// Helmet is wired in app.ts directly because it needs no per-request config.
import type { Request } from "express";
import type { CorsOptions } from "cors";

// CLIENT_URL holds the allowed frontend origin(s), e.g. "http://localhost:3000".
// Separate multiple origins with a comma. Unset means no cross-origin access.
export function parseAllowedOrigins(raw: string | undefined): string[] {
    if (!raw) {
        return [];
    }

    return raw
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);
}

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
        // The refresh token lives in an httpOnly cookie scoped to /api/auth,
        // so cross-origin frontends must call with credentials: "include".
        credentials: true
    });
}
