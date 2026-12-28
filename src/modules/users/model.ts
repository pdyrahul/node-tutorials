import { Schema, model } from "mongoose";
import type { UserRecord } from "./types.ts";

// User schema stores only the password hash, never the plain password.
const userSchema = new Schema<UserRecord>(
    {
        // Numeric id matches the task API convention; unique + index prevents duplicates.
        id: { type: Number, required: true, unique: true, index: true },
        name: { type: String, required: true, trim: true },
        // Unique email prevents duplicate accounts; stored lowercase.
        email: {
            type: String,
            required: true,
            unique: true,
            index: true,
            lowercase: true,
            trim: true
        },
        passwordHash: { type: String, required: true },
        // Password reset tokens are stored hashed and cleared after use.
        resetTokenHash: { type: String, index: true },
        resetTokenExpiresAt: { type: Date }
    },
    { versionKey: false }
);

// Mongoose pluralizes "User" to the collection name "users".
export const UserModel = model<UserRecord>("User", userSchema);
