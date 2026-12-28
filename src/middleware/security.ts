// Security-related middleware config: CORS.
// Helmet is wired in app.ts directly because it needs no per-request config.
// CLIENT_URL holds the allowed frontend origin(s), e.g. "http://localhost:3000".
// Separate multiple origins with a comma. Unset means no cross-origin access.

// Parse CLIENT_URL for each CORS decision so environment changes and test setup
// take effect before the middleware handles a request.
export function parseAllowedOrigins(raw: string | undefined): string[] {
    if (!raw) {
        return [];
    }

    return raw
        .split(",")
        .map((origin) => origin.trim())
        .filter((origin) => {
            try {
                new URL(origin);
                return true;
            } catch {
                return false;
            }
        });
}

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
