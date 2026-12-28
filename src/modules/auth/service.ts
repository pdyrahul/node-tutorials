import crypto from "node:crypto";
import jwt from "jsonwebtoken";

const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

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
        expiresIn: ACCESS_TOKEN_TTL_SECONDS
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
    return crypto.createHash("sha256").update(token).digest("hex");
}
