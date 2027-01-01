import crypto from "node:crypto";
import jwt from "jsonwebtoken";

const DEFAULT_ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const DEFAULT_REFRESH_TOKEN_TTL_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

function readPositiveInt(raw: string | undefined, fallback: number): number {
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? value : fallback;
}

function getAccessTokenTtlSeconds(): number {
    return readPositiveInt(
        process.env.ACCESS_TOKEN_TTL_SECONDS,
        DEFAULT_ACCESS_TOKEN_TTL_SECONDS
    );
}

function getRefreshTokenTtlMs(): number {
    return (
        readPositiveInt(
            process.env.REFRESH_TOKEN_TTL_DAYS,
            DEFAULT_REFRESH_TOKEN_TTL_DAYS
        ) * DAY_MS
    );
}

function getJwtSecret(): string {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
        throw new Error("JWT_SECRET is not configured");
    }

    return secret;
}

export function signAccessToken(userId: number): string {
    return jwt.sign({ userId }, getJwtSecret(), {
        algorithm: "HS256",
        expiresIn: getAccessTokenTtlSeconds()
    });
}

// Verify signature and expiry, then return the trusted numeric user id.
export function verifyAccessToken(token: string): number {
    const payload = jwt.verify(token, getJwtSecret(), {
        algorithms: ["HS256"]
    });

    if (
        typeof payload === "string" ||
        typeof payload.userId !== "number" ||
        !Number.isInteger(payload.userId) ||
        payload.userId <= 0
    ) {
        throw new Error("Invalid access token payload");
    }

    return payload.userId;
}

function hashToken(token: string): string {
    return crypto.createHash("sha256").update(token).digest("hex");
}

export function createPasswordResetToken(): {
    token: string;
    tokenHash: string;
    expiresAt: Date;
} {
    const token = crypto.randomBytes(32).toString("hex");

    return {
        token,
        tokenHash: hashResetToken(token),
        expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS)
    };
}

export function hashResetToken(token: string): string {
    return hashToken(token);
}

// Refresh tokens are opaque random strings stored only as a sha256 hash.
// Tokens created by rotating an existing session keep the same familyId so
// a reused token can revoke the entire family.
export function createRefreshToken(
    userId: number,
    familyId?: string
): {
    token: string;
    tokenHash: string;
    userId: number;
    familyId: string;
    expiresAt: Date;
} {
    const token = crypto.randomBytes(48).toString("hex");

    return {
        token,
        tokenHash: hashRefreshToken(token),
        userId,
        familyId: familyId ?? crypto.randomBytes(16).toString("hex"),
        expiresAt: new Date(Date.now() + getRefreshTokenTtlMs())
    };
}

export function hashRefreshToken(token: string): string {
    return hashToken(token);
}
