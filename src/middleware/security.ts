// Security-related middleware config: CORS.
// Helmet is wired in app.ts directly because it needs no per-request config.
// CLIENT_URL holds the allowed frontend origin(s), e.g. "http://localhost:3000".
// Separate multiple origins with a comma. Unset means no cross-origin access.

// Parse CLIENT_URL once at module load. The list is static for the life of
// the process; if you need dynamic reloading, restart the process.
function parseAllowedOrigins(raw: string | undefined): string[] {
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

// Export the static origin list so app.ts can use it directly.
export const allowedOrigins: string[] = parseAllowedOrigins(process.env.CLIENT_URL);

// cors() options – origin is the static list above; credentials false because
// auth uses Bearer tokens in the Authorization header, not cookies (until
// httpOnly cookies are set on login, at which point the browser sends them
// automatically for same‑origin requests).
export const corsOptions = {
    origin: allowedOrigins,
    methods: ["GET", "POST", "PATCH", "DELETE"],
    credentials: false
};
