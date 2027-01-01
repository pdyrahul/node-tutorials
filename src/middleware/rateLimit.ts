// Rate limiters: cheap protection against brute force and abuse.
// In-memory counters are per process, which is enough for a single instance;
// a multi-instance deploy would swap in a shared store (e.g. Redis).
import { rateLimit } from "express-rate-limit";

// All limiters share one window; only the counts are configurable.
const WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_GLOBAL_LIMIT = 300;
const DEFAULT_AUTH_LIMIT = 10;
const DEFAULT_SESSION_LIMIT = 60;

function readPositiveInt(raw: string | undefined, fallback: number): number {
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? value : fallback;
}

// Limits are read per request (not at module load) via the function form of
// `limit`, so tests and dev workflows can raise them without a restart.
function readGlobalLimit(): number {
    return readPositiveInt(process.env.RATE_LIMIT_GLOBAL, DEFAULT_GLOBAL_LIMIT);
}

function readAuthLimit(): number {
    return readPositiveInt(process.env.RATE_LIMIT_AUTH, DEFAULT_AUTH_LIMIT);
}

function readSessionLimit(): number {
    return readPositiveInt(process.env.RATE_LIMIT_SESSION, DEFAULT_SESSION_LIMIT);
}

// One shared JSON body for both limiters keeps the API response shape uniform.
const tooManyRequestsBody = {
    success: false,
    message: "Too many requests, please try again later"
};

// Applies to every route: a coarse ceiling per IP for the whole API.
export const globalLimiter = rateLimit({
    windowMs: WINDOW_MS,
    limit: () => readGlobalLimit(),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: tooManyRequestsBody
});

// Applies only to credential-sensitive auth routes (login, register,
// forgot/reset password) where hammering is the realistic attack.
export const authLimiter = rateLimit({
    windowMs: WINDOW_MS,
    limit: () => readAuthLimit(),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: tooManyRequestsBody
});

// Applies to session routes (refresh, logout): normal use hits these
// periodically because access tokens are short-lived, so the budget is
// higher than the credential endpoints but still capped per IP.
export const sessionLimiter = rateLimit({
    windowMs: WINDOW_MS,
    limit: () => readSessionLimit(),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: tooManyRequestsBody
});
