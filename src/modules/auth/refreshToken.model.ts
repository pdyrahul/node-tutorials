import { Schema, model } from "mongoose";

// One document per issued refresh token. Rotated tokens stay until they
// expire so reuse of an old token can still be detected and traced to a family.
export interface RefreshTokenRecord {
    tokenHash: string;
    userId: number;
    familyId: string;
    expiresAt: Date;
    usedAt?: Date;
}

const refreshTokenSchema = new Schema<RefreshTokenRecord>(
    {
        tokenHash: { type: String, required: true, unique: true },
        userId: { type: Number, required: true, index: true },
        familyId: { type: String, required: true, index: true },
        expiresAt: { type: Date, required: true },
        usedAt: { type: Date }
    },
    { versionKey: false }
);

// MongoDB removes expired token documents automatically (TTL index).
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshTokenModel = model<RefreshTokenRecord>(
    "RefreshToken",
    refreshTokenSchema
);
