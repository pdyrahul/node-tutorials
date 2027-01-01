import { RefreshTokenModel } from "./refreshToken.model.ts";
import type { RefreshTokenRecord } from "./refreshToken.model.ts";

export interface CreateRefreshTokenInput {
    tokenHash: string;
    userId: number;
    familyId: string;
    expiresAt: Date;
}

async function create(input: CreateRefreshTokenInput): Promise<void> {
    await RefreshTokenModel.create(input);
}

async function findByHash(
    tokenHash: string
): Promise<RefreshTokenRecord | undefined> {
    const token = await RefreshTokenModel.findOne({ tokenHash }).lean();

    return token ?? undefined;
}

// Atomically mark a still-valid, unused token as used. Only one concurrent
// refresh can succeed; the returned record is the pre-update document.
async function consume(
    tokenHash: string,
    now: Date
): Promise<RefreshTokenRecord | undefined> {
    const token = await RefreshTokenModel.findOneAndUpdate(
        {
            tokenHash,
            usedAt: { $exists: false },
            expiresAt: { $gt: now }
        },
        { $set: { usedAt: now } },
        { returnDocument: "before" }
    ).lean();

    return token ?? undefined;
}

async function deleteByHash(tokenHash: string): Promise<void> {
    await RefreshTokenModel.deleteOne({ tokenHash });
}

async function deleteByFamily(familyId: string): Promise<void> {
    await RefreshTokenModel.deleteMany({ familyId });
}

async function deleteAllForUser(userId: number): Promise<void> {
    await RefreshTokenModel.deleteMany({ userId });
}

export const refreshTokenRepository = {
    create,
    findByHash,
    consume,
    deleteByHash,
    deleteByFamily,
    deleteAllForUser
};
