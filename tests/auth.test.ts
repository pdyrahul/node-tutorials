// Auth validation and HTTP tests against the real Express app and in-memory MongoDB.
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { Server } from "node:http";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../src/app.ts";
import { connectDB, disconnectDB } from "../src/config/db.ts";
import { mailer } from "../src/modules/auth/email.ts";
import { RefreshTokenModel } from "../src/modules/auth/refreshToken.model.ts";
import {
    parseForgotPasswordInput,
    parseLoginInput,
    parseRegisterInput,
    parseResetPasswordInput
} from "../src/modules/auth/validation.ts";
import { CounterModel } from "../src/modules/shared/counter.ts";
import { UserModel } from "../src/modules/users/model.ts";
import type { User } from "../src/modules/users/types.ts";

const TEST_JWT_SECRET = "test-jwt-secret";
const originalSendWelcomeEmail = mailer.sendWelcomeEmail;
const originalSendPasswordResetEmail = mailer.sendPasswordResetEmail;

let server: Server | undefined;
let baseUrl = "";
let mongoServer: MongoMemoryServer | undefined;
let sentWelcomeEmails: User[] = [];
let failWelcomeEmail = false;
let sentPasswordResetEmails: Array<{ email: string; token: string }> = [];
let failPasswordResetEmail = false;

before(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri("auth_test");
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    // Raise the per-IP auth rate limit: this file exercises the auth
    // endpoints many more times than the production default of 10 allows.
    process.env.RATE_LIMIT_AUTH = "1000";
    process.env.RATE_LIMIT_GLOBAL = "1000";
    process.env.RATE_LIMIT_SESSION = "1000";
    await connectDB();
    await UserModel.init();
    await RefreshTokenModel.init();

    await new Promise<void>((resolve) => {
        server = app.listen(0, "127.0.0.1", () => resolve());
    });

    const address = server.address();

    if (!address || typeof address === "string") {
        throw new Error("Test server did not bind to a port");
    }

    baseUrl = `http://127.0.0.1:${address.port}`;
});

beforeEach(async () => {
    await Promise.all([
        UserModel.deleteMany({}),
        RefreshTokenModel.deleteMany({}),
        CounterModel.deleteMany({})
    ]);

    sentWelcomeEmails = [];
    failWelcomeEmail = false;
    mailer.sendWelcomeEmail = async (user) => {
        sentWelcomeEmails.push(user);

        if (failWelcomeEmail) {
            throw new Error("SMTP unavailable");
        }
    };

    sentPasswordResetEmails = [];
    failPasswordResetEmail = false;
    mailer.sendPasswordResetEmail = async (email, token) => {
        sentPasswordResetEmails.push({ email, token });

        if (failPasswordResetEmail) {
            throw new Error("SMTP unavailable");
        }
    };
});

after(async () => {
    mailer.sendWelcomeEmail = originalSendWelcomeEmail;
    mailer.sendPasswordResetEmail = originalSendPasswordResetEmail;

    if (server) {
        await new Promise<void>((resolve, reject) => {
            server?.close((err) => (err ? reject(err) : resolve()));
        });
    }

    delete process.env.MONGODB_URI;
    delete process.env.JWT_SECRET;
    delete process.env.RATE_LIMIT_AUTH;
    delete process.env.RATE_LIMIT_GLOBAL;
    delete process.env.RATE_LIMIT_SESSION;
    await disconnectDB();
    await mongoServer?.stop();
});

async function registerTestUser(): Promise<void> {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            name: "Test User",
            email: "test@example.com",
            password: "password123"
        })
    });

    assert.equal(response.status, 201);
}

async function loginTestUser(): Promise<string> {
    await registerTestUser();

    const response = await loginResponse();

    assert.equal(response.status, 200);

    const body = (await response.json()) as {
        data: { token: string };
    };

    return body.data.token;
}

function loginResponse(): Promise<Response> {
    return fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            email: "test@example.com",
            password: "password123"
        })
    });
}

function refreshTokenFrom(response: Response): string {
    const header = response.headers.get("set-cookie");
    assert.ok(header, "expected a Set-Cookie header");
    const match = header.match(/refreshToken=([^;]+)/);
    assert.ok(match?.[1], `expected refreshToken cookie in "${header}"`);
    return match[1];
}

function refreshRequest(token?: string): Promise<Response> {
    return fetch(`${baseUrl}/api/auth/refresh`, {
        method: "POST",
        headers: token ? { cookie: `refreshToken=${token}` } : undefined
    });
}

test("parseRegisterInput normalizes fields and rejects invalid input", () => {
    assert.deepEqual(
        parseRegisterInput({
            name: "  Test User  ",
            email: "  Test@Example.COM  ",
            password: "password123"
        }),
        {
            name: "Test User",
            email: "test@example.com",
            password: "password123"
        }
    );

    assert.equal(parseRegisterInput(null), null);
    assert.equal(
        parseRegisterInput({
            name: "Test User",
            email: "not-an-email",
            password: "password123"
        }),
        null
    );
    assert.equal(
        parseRegisterInput({
            name: "Test User",
            email: "test@example.com",
            password: "short"
        }),
        null
    );
    assert.equal(
        parseRegisterInput({
            name: "Test User",
            email: "test@example.com",
            password: "password123",
            role: "admin"
        }),
        null
    );
});

test("parseLoginInput normalizes email and rejects invalid input", () => {
    assert.deepEqual(
        parseLoginInput({
            email: "  Test@Example.COM  ",
            password: "password123"
        }),
        {
            email: "test@example.com",
            password: "password123"
        }
    );

    assert.equal(parseLoginInput(null), null);
    assert.equal(
        parseLoginInput({ email: "not-an-email", password: "password123" }),
        null
    );
    assert.equal(
        parseLoginInput({ email: "test@example.com", password: "" }),
        null
    );
    assert.equal(
        parseLoginInput({
            email: "test@example.com",
            password: "password123",
            name: "Extra field"
        }),
        null
    );
});

test("parseForgotPasswordInput and parseResetPasswordInput validate input", () => {
    assert.deepEqual(
        parseForgotPasswordInput({ email: "  Test@Example.COM  " }),
        { email: "test@example.com" }
    );
    assert.equal(parseForgotPasswordInput({ email: "bad" }), null);
    assert.equal(
        parseForgotPasswordInput({ email: "test@example.com", extra: true }),
        null
    );
    assert.deepEqual(
        parseResetPasswordInput({
            token: "  reset-token  ",
            newPassword: "newpassword"
        }),
        { token: "reset-token", newPassword: "newpassword" }
    );
    assert.equal(
        parseResetPasswordInput({ token: "", newPassword: "newpassword" }),
        null
    );
    assert.equal(
        parseResetPasswordInput({ token: "reset-token", newPassword: "short" }),
        null
    );
    assert.equal(
        parseResetPasswordInput({
            token: "reset-token",
            newPassword: "newpassword",
            extra: true
        }),
        null
    );
});

test("POST /api/auth/register creates a user with a hashed password", async () => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            name: "  Test User  ",
            email: "Test@Example.com",
            password: "password123"
        })
    });

    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), {
        success: true,
        message: "User registered successfully",
        data: {
            id: 1,
            name: "Test User",
            email: "test@example.com"
        }
    });

    const stored = await UserModel.findOne({ email: "test@example.com" }).lean();
    assert.ok(stored);
    assert.notEqual(stored.passwordHash, "password123");
    assert.equal(await bcrypt.compare("password123", stored.passwordHash), true);
});

test("POST /api/auth/register rejects invalid data and duplicate emails", async () => {
    const invalidResponse = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            name: "Test User",
            email: "test@example.com",
            password: "short"
        })
    });

    assert.equal(invalidResponse.status, 400);
    assert.deepEqual(await invalidResponse.json(), {
        success: false,
        message: "Invalid user data"
    });

    const firstResponse = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            name: "Test User",
            email: "test@example.com",
            password: "password123"
        })
    });
    assert.equal(firstResponse.status, 201);

    const duplicateResponse = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            name: "Another User",
            email: "TEST@EXAMPLE.COM",
            password: "password456"
        })
    });

    assert.equal(duplicateResponse.status, 409);
    assert.deepEqual(await duplicateResponse.json(), {
        success: false,
        message: "Email already registered"
    });
    assert.equal(await UserModel.countDocuments(), 1);
});

test("POST /api/auth/login returns a JWT and public user", async () => {
    await registerTestUser();

    const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            email: "  TEST@example.COM  ",
            password: "password123"
        })
    });

    assert.equal(response.status, 200);

    const body = (await response.json()) as {
        success: boolean;
        message: string;
        data: {
            token: string;
            user: { id: number; name: string; email: string };
        };
    };

    assert.equal(body.success, true);
    assert.equal(body.message, "Login successful");
    assert.deepEqual(body.data.user, {
        id: 1,
        name: "Test User",
        email: "test@example.com"
    });
    assert.deepEqual(Object.keys(body.data.user).sort(), [
        "email",
        "id",
        "name"
    ]);

    const decoded = jwt.verify(body.data.token, TEST_JWT_SECRET) as {
        userId: number;
        iat: number;
        exp: number;
    };

    assert.equal(decoded.userId, 1);
    assert.equal(decoded.exp - decoded.iat, 900);

    const setCookie = response.headers.get("set-cookie");
    assert.ok(setCookie);
    assert.match(setCookie, /refreshToken=[a-f0-9]{96}/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /Path=\/api\/auth/i);
    assert.match(setCookie, /SameSite=Strict/i);

    const rawRefreshToken = refreshTokenFrom(response);
    const stored = await RefreshTokenModel.findOne({ userId: 1 }).lean();
    assert.ok(stored);
    assert.equal(
        stored.tokenHash,
        createHash("sha256").update(rawRefreshToken).digest("hex")
    );
    assert.notEqual(stored.tokenHash, rawRefreshToken);
    assert.ok(stored.familyId);
    assert.equal(stored.usedAt, undefined);

    const remainingMs = new Date(stored.expiresAt).getTime() - Date.now();
    assert.ok(remainingMs > 6 * 24 * 60 * 60 * 1000);
    assert.ok(remainingMs <= 7 * 24 * 60 * 60 * 1000);
});

test("POST /api/auth/refresh rotates the refresh token and reuse revokes the family", async () => {
    await registerTestUser();
    const login = await loginResponse();
    assert.equal(login.status, 200);
    const firstRefreshToken = refreshTokenFrom(login);

    const rotated = await refreshRequest(firstRefreshToken);
    assert.equal(rotated.status, 200);
    const secondRefreshToken = refreshTokenFrom(rotated);
    assert.notEqual(secondRefreshToken, firstRefreshToken);

    const rotatedBody = (await rotated.json()) as {
        success: boolean;
        message: string;
        data: { token: string };
    };
    assert.equal(rotatedBody.success, true);
    assert.equal(rotatedBody.message, "Token refreshed successfully");

    const decoded = jwt.verify(rotatedBody.data.token, TEST_JWT_SECRET) as {
        userId: number;
        iat: number;
        exp: number;
    };
    assert.equal(decoded.userId, 1);
    assert.equal(decoded.exp - decoded.iat, 900);

    const meResponse = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { authorization: `Bearer ${rotatedBody.data.token}` }
    });
    assert.equal(meResponse.status, 200);

    const oldHash = createHash("sha256").update(firstRefreshToken).digest("hex");
    const newHash = createHash("sha256").update(secondRefreshToken).digest("hex");
    const oldDoc = await RefreshTokenModel.findOne({ tokenHash: oldHash }).lean();
    assert.ok(oldDoc?.usedAt);
    assert.equal(
        await RefreshTokenModel.countDocuments({
            tokenHash: newHash,
            usedAt: { $exists: false }
        }),
        1
    );

    // Reusing a rotated token is treated as theft: the whole family is revoked.
    const reuse = await refreshRequest(firstRefreshToken);
    assert.equal(reuse.status, 401);
    assert.deepEqual(await reuse.json(), {
        success: false,
        message: "Invalid or expired refresh token"
    });
    assert.equal(await RefreshTokenModel.countDocuments({ userId: 1 }), 0);

    const afterReuse = await refreshRequest(secondRefreshToken);
    assert.equal(afterReuse.status, 401);
    assert.deepEqual(await afterReuse.json(), {
        success: false,
        message: "Invalid or expired refresh token"
    });
});

test("POST /api/auth/refresh rejects missing, unknown, and expired tokens", async () => {
    const missing = await refreshRequest();
    assert.equal(missing.status, 401);
    assert.deepEqual(await missing.json(), {
        success: false,
        message: "Invalid or expired refresh token"
    });
    assert.match(missing.headers.get("set-cookie") ?? "", /refreshToken=;/);

    const unknown = await refreshRequest("a".repeat(96));
    assert.equal(unknown.status, 401);
    assert.deepEqual(await unknown.json(), {
        success: false,
        message: "Invalid or expired refresh token"
    });

    await registerTestUser();
    const login = await loginResponse();
    assert.equal(login.status, 200);
    const rawToken = refreshTokenFrom(login);
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    await RefreshTokenModel.updateOne(
        { tokenHash },
        { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );

    const expired = await refreshRequest(rawToken);
    assert.equal(expired.status, 401);
    assert.deepEqual(await expired.json(), {
        success: false,
        message: "Invalid or expired refresh token"
    });
    assert.equal(await RefreshTokenModel.countDocuments({ userId: 1 }), 0);
});

test("POST /api/auth/logout revokes only the current refresh token and clears the cookie", async () => {
    await registerTestUser();
    const firstLogin = await loginResponse();
    const secondLogin = await loginResponse();
    assert.equal(firstLogin.status, 200);
    assert.equal(secondLogin.status, 200);
    const firstToken = refreshTokenFrom(firstLogin);
    const secondToken = refreshTokenFrom(secondLogin);
    assert.notEqual(firstToken, secondToken);

    const logout = await fetch(`${baseUrl}/api/auth/logout`, {
        method: "POST",
        headers: { cookie: `refreshToken=${firstToken}` }
    });
    assert.equal(logout.status, 200);
    assert.deepEqual(await logout.json(), {
        success: true,
        message: "Logged out successfully"
    });
    assert.match(logout.headers.get("set-cookie") ?? "", /refreshToken=;/);

    assert.equal((await refreshRequest(firstToken)).status, 401);

    // Another login is a separate session family and stays valid.
    const otherSession = await refreshRequest(secondToken);
    assert.equal(otherSession.status, 200);

    const logoutWithoutCookie = await fetch(`${baseUrl}/api/auth/logout`, {
        method: "POST"
    });
    assert.equal(logoutWithoutCookie.status, 200);
    assert.deepEqual(await logoutWithoutCookie.json(), {
        success: true,
        message: "Logged out successfully"
    });
});

test("POST /api/auth/login returns the same 401 for wrong password and unknown email", async () => {
    await registerTestUser();

    const wrongPasswordResponse = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            email: "test@example.com",
            password: "wrong-password"
        })
    });

    assert.equal(wrongPasswordResponse.status, 401);
    assert.deepEqual(await wrongPasswordResponse.json(), {
        success: false,
        message: "Invalid email or password"
    });

    const unknownEmailResponse = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            email: "unknown@example.com",
            password: "password123"
        })
    });

    assert.equal(unknownEmailResponse.status, 401);
    assert.deepEqual(await unknownEmailResponse.json(), {
        success: false,
        message: "Invalid email or password"
    });
});

test("POST /api/auth/login rejects invalid data", async () => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            email: "test@example.com",
            password: ""
        })
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
        success: false,
        message: "Invalid login data"
    });
});

test("POST /api/auth/register sends welcome email in background and ignores mail failure", async () => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            name: "Test User",
            email: "test@example.com",
            password: "password123"
        })
    });

    assert.equal(response.status, 201);
    assert.deepEqual(sentWelcomeEmails, [
        { id: 1, name: "Test User", email: "test@example.com" }
    ]);

    failWelcomeEmail = true;
    const loggedErrors: unknown[][] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => {
        loggedErrors.push(args);
    };

    try {
        const failedMailResponse = await fetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                name: "Second User",
                email: "second@example.com",
                password: "password123"
            })
        });

        assert.equal(failedMailResponse.status, 201);
        await new Promise<void>((resolve) => setImmediate(resolve));
        assert.equal(loggedErrors.length, 1);
        assert.equal(loggedErrors[0]?.[0], "Failed to send welcome email");
        assert.equal(sentWelcomeEmails.length, 2);
    } finally {
        console.error = originalError;
    }
});

test("POST /api/auth/forgot-password stores a hashed token and emails a reset link", async () => {
    await registerTestUser();

    const response = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "  TEST@example.COM  " })
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        success: true,
        message: "If the email exists, a reset link has been sent"
    });

    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(sentPasswordResetEmails.length, 1);

    const sent = sentPasswordResetEmails[0];
    assert.ok(sent);
    assert.equal(sent.email, "test@example.com");
    assert.match(sent.token, /^[a-f0-9]{64}$/);

    const stored = await UserModel.findOne({ email: "test@example.com" }).lean();
    assert.ok(stored);
    assert.equal(
        stored.resetTokenHash,
        createHash("sha256").update(sent.token).digest("hex")
    );
    assert.notEqual(stored.resetTokenHash, sent.token);
    assert.ok(stored.resetTokenExpiresAt);

    const expiresAt = new Date(stored.resetTokenExpiresAt).getTime();
    assert.ok(expiresAt > Date.now());
    assert.ok(expiresAt <= Date.now() + 16 * 60 * 1000);
});

test("POST /api/auth/forgot-password returns the same response for unknown emails", async () => {
    const response = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "unknown@example.com" })
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        success: true,
        message: "If the email exists, a reset link has been sent"
    });

    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.deepEqual(sentPasswordResetEmails, []);
    assert.equal(await UserModel.countDocuments(), 0);

    const invalidResponse = await fetch(
        `${baseUrl}/api/auth/forgot-password`,
        {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email: "not-an-email" })
        }
    );

    assert.equal(invalidResponse.status, 400);
    assert.deepEqual(await invalidResponse.json(), {
        success: false,
        message: "Invalid email"
    });
});

test("forgot-password still returns generic 200 when reset email fails", async () => {
    await registerTestUser();
    failPasswordResetEmail = true;
    const loggedErrors: unknown[][] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => {
        loggedErrors.push(args);
    };

    try {
        const response = await fetch(`${baseUrl}/api/auth/forgot-password`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email: "test@example.com" })
        });

        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), {
            success: true,
            message: "If the email exists, a reset link has been sent"
        });

        await new Promise<void>((resolve) => setImmediate(resolve));
        assert.equal(loggedErrors.length, 1);
        assert.equal(loggedErrors[0]?.[0], "Failed to send password reset email");
    } finally {
        console.error = originalError;
    }
});

test("POST /api/auth/reset-password updates password and token is single-use", async () => {
    await registerTestUser();

    const loginBeforeReset = await loginResponse();
    assert.equal(loginBeforeReset.status, 200);
    const refreshBeforeReset = refreshTokenFrom(loginBeforeReset);

    const forgotResponse = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "test@example.com" })
    });
    assert.equal(forgotResponse.status, 200);

    await new Promise<void>((resolve) => setImmediate(resolve));
    const token = sentPasswordResetEmails[0]?.token;
    assert.ok(token);

    const resetResponse = await fetch(`${baseUrl}/api/auth/reset-password`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, newPassword: "newpassword456" })
    });

    assert.equal(resetResponse.status, 200);
    assert.deepEqual(await resetResponse.json(), {
        success: true,
        message: "Password reset successfully"
    });

    const stored = await UserModel.findOne({ email: "test@example.com" }).lean();
    assert.equal(stored?.resetTokenHash, undefined);
    assert.equal(stored?.resetTokenExpiresAt, undefined);

    // Resetting the password ends every existing session.
    assert.equal(await RefreshTokenModel.countDocuments({ userId: 1 }), 0);
    const revokedRefresh = await refreshRequest(refreshBeforeReset);
    assert.equal(revokedRefresh.status, 401);

    const oldLoginResponse = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            email: "test@example.com",
            password: "password123"
        })
    });
    assert.equal(oldLoginResponse.status, 401);

    const newLoginResponse = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            email: "test@example.com",
            password: "newpassword456"
        })
    });
    assert.equal(newLoginResponse.status, 200);

    const reuseResponse = await fetch(`${baseUrl}/api/auth/reset-password`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, newPassword: "anotherpassword789" })
    });
    assert.equal(reuseResponse.status, 400);
    assert.deepEqual(await reuseResponse.json(), {
        success: false,
        message: "Invalid or expired reset token"
    });
});

test("POST /api/auth/reset-password rejects invalid, expired, and malformed requests", async () => {
    await registerTestUser();

    const invalidTokenResponse = await fetch(
        `${baseUrl}/api/auth/reset-password`,
        {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                token: "a".repeat(64),
                newPassword: "newpassword456"
            })
        }
    );
    assert.equal(invalidTokenResponse.status, 400);
    assert.deepEqual(await invalidTokenResponse.json(), {
        success: false,
        message: "Invalid or expired reset token"
    });

    const invalidBodyResponse = await fetch(
        `${baseUrl}/api/auth/reset-password`,
        {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ token: "abc", newPassword: "short" })
        }
    );
    assert.equal(invalidBodyResponse.status, 400);
    assert.deepEqual(await invalidBodyResponse.json(), {
        success: false,
        message: "Invalid reset data"
    });

    const forgotResponse = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "test@example.com" })
    });
    assert.equal(forgotResponse.status, 200);

    await new Promise<void>((resolve) => setImmediate(resolve));
    const token = sentPasswordResetEmails[0]?.token;
    assert.ok(token);

    await UserModel.updateOne(
        { email: "test@example.com" },
        { $set: { resetTokenExpiresAt: new Date(Date.now() - 1000) } }
    );

    const expiredResponse = await fetch(
        `${baseUrl}/api/auth/reset-password`,
        {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ token, newPassword: "newpassword456" })
        }
    );
    assert.equal(expiredResponse.status, 400);
    assert.deepEqual(await expiredResponse.json(), {
        success: false,
        message: "Invalid or expired reset token"
    });

    const oldLoginResponse = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            email: "test@example.com",
            password: "password123"
        })
    });
    assert.equal(oldLoginResponse.status, 200);
});

test("GET /api/auth/me returns the current user with a valid token", async () => {
    const token = await loginTestUser();

    const response = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { authorization: `Bearer ${token}` }
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        success: true,
        data: {
            id: 1,
            name: "Test User",
            email: "test@example.com"
        }
    });
});

test("GET /api/auth/me rejects missing, malformed, invalid, and expired tokens", async () => {
    const expiredToken = jwt.sign({ userId: 1 }, TEST_JWT_SECRET, {
        algorithm: "HS256",
        expiresIn: -1
    });
    const wrongSecretToken = jwt.sign({ userId: 1 }, "wrong-secret", {
        algorithm: "HS256",
        expiresIn: 3600
    });
    const missingUserToken = jwt.sign({ userId: 999 }, TEST_JWT_SECRET, {
        algorithm: "HS256",
        expiresIn: 3600
    });
    const authHeaders = [
        undefined,
        "Basic abc",
        "Bearer ",
        "Bearer not-a-jwt",
        `Bearer ${expiredToken}`,
        `Bearer ${wrongSecretToken}`,
        `Bearer ${missingUserToken}`
    ];

    for (const authorization of authHeaders) {
        const response = await fetch(`${baseUrl}/api/auth/me`, {
            headers: authorization ? { authorization } : undefined
        });

        assert.equal(response.status, 401);
        assert.deepEqual(await response.json(), {
            success: false,
            message: "Unauthorized"
        });
    }
});

test("OpenAPI documents the auth endpoints", async () => {
    const response = await fetch(`${baseUrl}/openapi.json`);
    assert.equal(response.status, 200);

    const spec = (await response.json()) as {
        paths: Record<string, unknown>;
        components: { securitySchemes?: Record<string, unknown> };
    };
    assert.ok(spec.paths["/api/auth/register"]);
    assert.ok(spec.paths["/api/auth/login"]);
    assert.ok(spec.paths["/api/auth/refresh"]);
    assert.ok(spec.paths["/api/auth/logout"]);
    assert.ok(spec.paths["/api/auth/forgot-password"]);
    assert.ok(spec.paths["/api/auth/reset-password"]);
    assert.ok(spec.paths["/api/auth/me"]);
    assert.ok(spec.components.securitySchemes?.bearerAuth);
    assert.ok(spec.components.securitySchemes?.cookieAuth);
});
