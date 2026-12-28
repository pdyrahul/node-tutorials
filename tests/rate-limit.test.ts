// Rate limiting runs in its own test process, so the in-memory counters
// start fresh and small test limits never affect the other test files.
// Scenario budget: RATE_LIMIT_AUTH=3, RATE_LIMIT_GLOBAL=5, one client IP.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../src/app.ts";
import { connectDB, disconnectDB } from "../src/config/db.ts";

let server: Server | undefined;
let baseUrl = "";
let mongoServer: MongoMemoryServer | undefined;

before(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri("ratelimit_test");
    process.env.JWT_SECRET = "test-jwt-secret";
    // Small budgets so the 429 path is reachable without hammering the API.
    // Limiters read these per request, so setting them here is enough.
    process.env.RATE_LIMIT_AUTH = "3";
    process.env.RATE_LIMIT_GLOBAL = "5";

    await connectDB();

    await new Promise<void>((resolve) => {
        server = app.listen(0, "127.0.0.1", () => resolve());
    });

    const address = server.address();

    if (!address || typeof address === "string") {
        throw new Error("Test server did not bind to a port");
    }

    baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
    if (server) {
        await new Promise<void>((resolve, reject) => {
            server?.close((err) => (err ? reject(err) : resolve()));
        });
    }

    delete process.env.MONGODB_URI;
    delete process.env.JWT_SECRET;
    delete process.env.RATE_LIMIT_AUTH;
    delete process.env.RATE_LIMIT_GLOBAL;
    await disconnectDB();
    await mongoServer?.stop();
});

const TOO_MANY_REQUESTS = {
    success: false,
    message: "Too many requests, please try again later"
};

const jsonHeaders = { "content-type": "application/json" };

function loginAttempt(): Promise<Response> {
    return fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
            email: "user@example.com",
            password: "wrong-password"
        })
    });
}

test("auth routes share a strict limiter and every route respects the global limiter", async () => {
    // Auth budget 1 and 2: bad logins answer 401 while the budget lasts.
    // (Global budget 1 and 2 are consumed by the same requests.)
    const firstLogin = await loginAttempt();
    assert.equal(firstLogin.status, 401);
    const secondLogin = await loginAttempt();
    assert.equal(secondLogin.status, 401);

    // Auth budget 3: forgot-password draws from the same strict budget,
    // so triggering reset emails repeatedly is also capped.
    const forgotResponse = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ email: "user@example.com" })
    });
    assert.equal(forgotResponse.status, 200);

    // Auth budget is exhausted: the next login is blocked with JSON 429.
    // (Global budget 4 was consumed by this blocked request too.)
    const blockedLogin = await loginAttempt();
    assert.equal(blockedLogin.status, 429);
    assert.deepEqual(await blockedLogin.json(), TOO_MANY_REQUESTS);
    assert.ok(blockedLogin.headers.get("ratelimit-policy"));

    // Global budget 5: task routes are not covered by the strict auth
    // limiter (it would have blocked this as request 4), so this passes
    // requireAuth and fails with a normal 401.
    const tasksResponse = await fetch(`${baseUrl}/api/tasks`);
    assert.equal(tasksResponse.status, 401);

    // Global budget is exhausted: even the public root endpoint gets 429.
    const blockedRoot = await fetch(`${baseUrl}/`);
    assert.equal(blockedRoot.status, 429);
    assert.deepEqual(await blockedRoot.json(), TOO_MANY_REQUESTS);
    assert.ok(blockedRoot.headers.get("ratelimit-policy"));
});
