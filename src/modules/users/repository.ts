import { nextSequence } from "../shared/counter.ts";
import { UserModel } from "./model.ts";
import type { CreateUserInput, User, UserRecord } from "./types.ts";

// Counter document id for the users sequence in the shared counters collection.
const USER_COUNTER_ID = "users";

// Strip internal fields so controllers only return the public user shape.
export function toUser(user: UserRecord): User {
    return {
        id: user.id,
        name: user.name,
        email: user.email
    };
}

async function create(input: CreateUserInput): Promise<User> {
    const user = await UserModel.create({
        id: await nextSequence(USER_COUNTER_ID),
        ...input
    });

    return toUser(user);
}

// Login needs the hash too, so this returns the internal record.
async function findByEmail(email: string): Promise<UserRecord | undefined> {
    const user = await UserModel.findOne({ email }).lean();

    return user ?? undefined;
}

async function findById(id: number): Promise<User | undefined> {
    const user = await UserModel.findOne({ id }).lean();

    return user ? toUser(user) : undefined;
}

async function setResetToken(
    userId: number,
    resetTokenHash: string,
    resetTokenExpiresAt: Date
): Promise<void> {
    await UserModel.updateOne(
        { id: userId },
        { $set: { resetTokenHash, resetTokenExpiresAt } }
    );
}

async function findByResetToken(tokenHash: string): Promise<User | undefined> {
    const user = await UserModel.findOne({
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: { $gt: new Date() }
    }).lean();

    return user ? toUser(user) : undefined;
}

// Atomically consume the token and update the password so it works only once.
async function resetPasswordByToken(
    tokenHash: string,
    passwordHash: string
): Promise<boolean> {
    const user = await UserModel.findOneAndUpdate(
        {
            resetTokenHash: tokenHash,
            resetTokenExpiresAt: { $gt: new Date() }
        },
        {
            $set: { passwordHash },
            $unset: { resetTokenHash: "", resetTokenExpiresAt: "" }
        },
        { returnDocument: "after" }
    ).lean();

    return Boolean(user);
}

export const userRepository = {
    create,
    findByEmail,
    findById,
    setResetToken,
    findByResetToken,
    resetPasswordByToken
};
