// Repository tests for the users module against an in-memory MongoDB.
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import { connectDB, disconnectDB } from "../src/config/db.ts";
import { CounterModel } from "../src/modules/shared/counter.ts";
import { UserModel } from "../src/modules/users/model.ts";
import { userRepository } from "../src/modules/users/repository.ts";

let mongoServer: MongoMemoryServer | undefined;

before(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri("users_test");
    await connectDB();
    // Wait for unique indexes before testing duplicate email rejection.
    await UserModel.init();
});

beforeEach(async () => {
    await Promise.all([
        UserModel.deleteMany({}),
        CounterModel.deleteMany({})
    ]);
});

after(async () => {
    delete process.env.MONGODB_URI;
    await disconnectDB();
    await mongoServer?.stop();
});

test("userRepository assigns incrementing IDs and hides passwordHash", async () => {
    const first = await userRepository.create({
        name: "Test User",
        email: "test@example.com",
        passwordHash: "hash-1"
    });
    const second = await userRepository.create({
        name: "Second User",
        email: "second@example.com",
        passwordHash: "hash-2"
    });

    assert.deepEqual(first, {
        id: 1,
        name: "Test User",
        email: "test@example.com"
    });
    assert.deepEqual(second, {
        id: 2,
        name: "Second User",
        email: "second@example.com"
    });
    assert.equal("passwordHash" in first, false);

    const stored = await userRepository.findByEmail("test@example.com");
    assert.equal(stored?.passwordHash, "hash-1");
});

test("userRepository rejects duplicate emails", async () => {
    await userRepository.create({
        name: "Test User",
        email: "test@example.com",
        passwordHash: "hash-1"
    });

    await assert.rejects(
        userRepository.create({
            name: "Other User",
            email: "test@example.com",
            passwordHash: "hash-2"
        }),
        (error: unknown) => (error as { code?: number }).code === 11000
    );

    assert.equal(await UserModel.countDocuments(), 1);
});
