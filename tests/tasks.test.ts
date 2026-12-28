// Integration tests boot the real Express app against an in-memory MongoDB.
// Validation unit tests run in the same file alongside the HTTP tests.
import test, { after, before, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../src/app.ts";
import { connectDB, disconnectDB } from "../src/config/db.ts";
import { CounterModel } from "../src/modules/shared/counter.ts";
import { TaskModel } from "../src/modules/tasks/model.ts";
import {
    parseCreateTaskInput,
    parseTaskId,
    parseTaskListQuery,
    parseUpdateTaskInput
} from "../src/modules/tasks/validation.ts";

const TEST_JWT_SECRET = "test-jwt-secret";

let server: Server | undefined;
let baseUrl = "";
let mongoServer: MongoMemoryServer | undefined;

// RequireAuth only verifies the JWT, so signed tokens are enough for task tests.
function tokenFor(userId: number): string {
    return jwt.sign({ userId }, TEST_JWT_SECRET, {
        algorithm: "HS256",
        expiresIn: 3600
    });
}

function authHeaders(userId = 1): Record<string, string> {
    return { authorization: `Bearer ${tokenFor(userId)}` };
}

function jsonAuthHeaders(userId = 1): Record<string, string> {
    return {
        "content-type": "application/json",
        ...authHeaders(userId)
    };
}

// Start isolated MongoDB, connect Mongoose, then listen on an ephemeral port.
before(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri("tasks_test");
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.CLIENT_URL = "http://localhost:3000";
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

// Clear both collections before every test so test order does not matter.
beforeEach(async () => {
    await Promise.all([
        TaskModel.deleteMany({}),
        CounterModel.deleteMany({})
    ]);
});

// Close HTTP server, disconnect Mongoose, then stop the in-memory MongoDB.
after(async () => {
    if (server) {
        await new Promise<void>((resolve, reject) => {
            server?.close((err) => (err ? reject(err) : resolve()));
        });
    }

    delete process.env.MONGODB_URI;
    delete process.env.JWT_SECRET;
    delete process.env.CLIENT_URL;
    await disconnectDB();
    await mongoServer?.stop();
});

test("parseTaskId accepts positive integers only", () => {
    assert.equal(parseTaskId("2"), 2);
    assert.equal(parseTaskId("0"), null);
    assert.equal(parseTaskId("-1"), null);
    assert.equal(parseTaskId("1.5"), null);
    assert.equal(parseTaskId("abc"), null);
});

test("parseTaskListQuery applies defaults and validates all list params", () => {
    assert.deepEqual(parseTaskListQuery({}), {
        page: 1,
        limit: 20,
        sort: "id",
        order: "asc"
    });
    assert.deepEqual(parseTaskListQuery({ page: "2", limit: "10" }), {
        page: 2,
        limit: 10,
        sort: "id",
        order: "asc"
    });
    assert.deepEqual(parseTaskListQuery({ limit: "100" }), {
        page: 1,
        limit: 100,
        sort: "id",
        order: "asc"
    });
    assert.deepEqual(
        parseTaskListQuery({
            search: "  report  ",
            completed: "true",
            sort: "title",
            order: "desc"
        }),
        {
            page: 1,
            limit: 20,
            search: "report",
            completed: true,
            sort: "title",
            order: "desc"
        }
    );
    assert.deepEqual(parseTaskListQuery({ completed: "false", search: "   " }), {
        page: 1,
        limit: 20,
        completed: false,
        sort: "id",
        order: "asc"
    });

    assert.equal(parseTaskListQuery({ page: "0" }), null);
    assert.equal(parseTaskListQuery({ page: "-1" }), null);
    assert.equal(parseTaskListQuery({ page: "1.5" }), null);
    assert.equal(parseTaskListQuery({ page: "abc" }), null);
    assert.equal(parseTaskListQuery({ page: "" }), null);
    assert.equal(parseTaskListQuery({ limit: "0" }), null);
    assert.equal(parseTaskListQuery({ limit: "101" }), null);
    assert.equal(parseTaskListQuery({ page: ["1", "2"] }), null);
    assert.equal(parseTaskListQuery({ completed: "yes" }), null);
    assert.equal(parseTaskListQuery({ completed: ["true"] }), null);
    assert.equal(parseTaskListQuery({ sort: "userId" }), null);
    assert.equal(parseTaskListQuery({ order: "up" }), null);
    assert.equal(parseTaskListQuery({ search: ["report"] }), null);
    assert.equal(parseTaskListQuery({ search: "x".repeat(101) }), null);
    assert.equal(parseTaskListQuery({ unknown: "1" }), null);
    assert.equal(parseTaskListQuery(null), null);
});

test("create and update validation share the same rules", () => {
    assert.deepEqual(
        parseCreateTaskInput({
            title: "  New task  ",
            description: "  Some text  ",
            completed: false
        }),
        {
            title: "New task",
            description: "Some text",
            completed: false
        }
    );

    assert.equal(
        parseCreateTaskInput({
            title: "New task",
            description: "Some text",
            completed: false,
            id: 99
        }),
        null
    );

    assert.equal(
        parseCreateTaskInput({
            title: "New task",
            description: "Some text",
            completed: false,
            userId: 2
        }),
        null
    );

    assert.deepEqual(
        parseUpdateTaskInput({ description: "  Updated text  " }),
        { description: "Updated text" }
    );

    assert.equal(
        parseUpdateTaskInput({ description: "Updated text", id: 99 }),
        null
    );

    assert.equal(parseUpdateTaskInput({ userId: 2 }), null);
    assert.equal(parseUpdateTaskInput({}), null);
});

test("POST assigns incrementing IDs and GET lists persisted tasks", async () => {
    const createTask = async (title: string) => {
        const response = await fetch(`${baseUrl}/api/tasks`, {
            method: "POST",
            headers: jsonAuthHeaders(),
            body: JSON.stringify({
                title,
                description: `${title} description`,
                completed: false
            })
        });

        assert.equal(response.status, 201);

        return (await response.json()) as {
            data: { id: number; title: string };
        };
    };

    const first = await createTask("First task");
    const second = await createTask("Second task");

    assert.equal(first.data.id, 1);
    assert.equal(second.data.id, 2);

    const listResponse = await fetch(`${baseUrl}/api/tasks`, {
        headers: authHeaders()
    });
    assert.equal(listResponse.status, 200);

    const list = (await listResponse.json()) as {
        data: Array<{ id: number; title: string }>;
        pagination: {
            page: number;
            limit: number;
            total: number;
            totalPages: number;
        };
    };

    assert.deepEqual(
        list.data.map((task) => ({ id: task.id, title: task.title })),
        [
            { id: 1, title: "First task" },
            { id: 2, title: "Second task" }
        ]
    );
    assert.deepEqual(list.pagination, {
        page: 1,
        limit: 20,
        total: 2,
        totalPages: 1
    });
});

test("GET paginates tasks and rejects invalid pagination params", async () => {
    const emptyResponse = await fetch(`${baseUrl}/api/tasks`, {
        headers: authHeaders()
    });
    assert.equal(emptyResponse.status, 200);
    assert.deepEqual(await emptyResponse.json(), {
        success: true,
        data: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 }
    });

    for (let index = 1; index <= 5; index += 1) {
        const createResponse = await fetch(`${baseUrl}/api/tasks`, {
            method: "POST",
            headers: jsonAuthHeaders(),
            body: JSON.stringify({
                title: `Task ${index}`,
                description: `Task ${index} description`,
                completed: false
            })
        });

        assert.equal(createResponse.status, 201);
    }

    const pageResponse = await fetch(`${baseUrl}/api/tasks?page=2&limit=2`, {
        headers: authHeaders()
    });
    assert.equal(pageResponse.status, 200);
    assert.deepEqual(await pageResponse.json(), {
        success: true,
        data: [
            {
                id: 3,
                title: "Task 3",
                description: "Task 3 description",
                completed: false
            },
            {
                id: 4,
                title: "Task 4",
                description: "Task 4 description",
                completed: false
            }
        ],
        pagination: { page: 2, limit: 2, total: 5, totalPages: 3 }
    });

    const invalidPageResponse = await fetch(`${baseUrl}/api/tasks?page=0`, {
        headers: authHeaders()
    });
    assert.equal(invalidPageResponse.status, 400);
    assert.deepEqual(await invalidPageResponse.json(), {
        success: false,
        message: "Invalid query parameters"
    });

    const invalidLimitResponse = await fetch(`${baseUrl}/api/tasks?limit=101`, {
        headers: authHeaders()
    });
    assert.equal(invalidLimitResponse.status, 400);
    assert.deepEqual(await invalidLimitResponse.json(), {
        success: false,
        message: "Invalid query parameters"
    });
});

test("GET searches, filters, sorts, and paginates the filtered result set", async () => {
    const tasks = [
        { title: "Write report", description: "Quarterly report draft", completed: false },
        { title: "Fix C++ bug", description: "Escape [brackets] safely", completed: true },
        { title: "Buy milk", description: "Grocery report notes", completed: false },
        { title: "Alpha task", description: "Nothing here", completed: true },
        { title: "Zeta task", description: "REPORT final", completed: true }
    ];

    for (const task of tasks) {
        const response = await fetch(`${baseUrl}/api/tasks`, {
            method: "POST",
            headers: jsonAuthHeaders(),
            body: JSON.stringify(task)
        });
        assert.equal(response.status, 201);
    }

    // Another user's matching task must never appear in these results.
    const otherUserResponse = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: jsonAuthHeaders(2),
        body: JSON.stringify({
            title: "Report hidden",
            description: "Other user's task",
            completed: true
        })
    });
    assert.equal(otherUserResponse.status, 201);

    type ListBody = {
        data: Array<{ id: number; title: string }>;
        pagination: { page: number; limit: number; total: number; totalPages: number };
    };

    const getList = async (query: string): Promise<ListBody> => {
        const response = await fetch(`${baseUrl}/api/tasks${query}`, {
            headers: authHeaders()
        });
        assert.equal(response.status, 200);
        return (await response.json()) as ListBody;
    };

    const searchResponse = await getList("?search=report");
    assert.deepEqual(
        searchResponse.data.map((task) => task.id),
        [1, 3, 5]
    );
    assert.deepEqual(searchResponse.pagination, {
        page: 1,
        limit: 20,
        total: 3,
        totalPages: 1
    });

    // Search input is matched literally, even with regex metacharacters.
    const plusSearch = await getList(
        `?search=${encodeURIComponent("C++")}`
    );
    assert.deepEqual(
        plusSearch.data.map((task) => task.id),
        [2]
    );
    const bracketsSearch = await getList(
        `?search=${encodeURIComponent("[brackets]")}`
    );
    assert.deepEqual(
        bracketsSearch.data.map((task) => task.id),
        [2]
    );

    const incompleteResponse = await getList("?completed=false");
    assert.deepEqual(
        incompleteResponse.data.map((task) => task.id),
        [1, 3]
    );
    const completedResponse = await getList("?completed=true");
    assert.deepEqual(
        completedResponse.data.map((task) => task.id),
        [2, 4, 5]
    );

    const titleDesc = await getList("?sort=title&order=desc");
    assert.deepEqual(
        titleDesc.data.map((task) => task.id),
        [5, 1, 2, 3, 4]
    );
    const titleAsc = await getList("?sort=title&order=asc");
    assert.deepEqual(
        titleAsc.data.map((task) => task.id),
        [4, 3, 2, 1, 5]
    );

    const idDesc = await getList("?sort=id&order=desc");
    assert.deepEqual(
        idDesc.data.map((task) => task.id),
        [5, 4, 3, 2, 1]
    );

    const completedAsc = await getList("?sort=completed&order=asc");
    assert.deepEqual(
        completedAsc.data.map((task) => task.id),
        [1, 3, 2, 4, 5]
    );

    const combined = await getList(
        "?search=report&completed=false&sort=id&order=desc&page=1&limit=1"
    );
    assert.deepEqual(
        combined.data.map((task) => task.id),
        [3]
    );
    assert.deepEqual(combined.pagination, {
        page: 1,
        limit: 1,
        total: 2,
        totalPages: 2
    });

    // Empty search is ignored; invalid list params return JSON 400.
    const emptySearch = await getList("?search=");
    assert.equal(emptySearch.data.length, 5);

    for (const invalidQuery of [
        "?completed=yes",
        "?sort=userId",
        "?order=up",
        "?unknown=1"
    ]) {
        const response = await fetch(`${baseUrl}/api/tasks${invalidQuery}`, {
            headers: authHeaders()
        });
        assert.equal(response.status, 400);
        assert.deepEqual(await response.json(), {
            success: false,
            message: "Invalid query parameters"
        });
    }
});

test("POST and PATCH both trim description and reject extra fields", async () => {
    const createResponse = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: jsonAuthHeaders(),
        body: JSON.stringify({
            title: "  New task  ",
            description: "  New description  ",
            completed: false
        })
    });

    assert.equal(createResponse.status, 201);

    const created = (await createResponse.json()) as {
        data: { id: number; title: string; description: string };
    };

    assert.equal(created.data.title, "New task");
    assert.equal(created.data.description, "New description");

    const updateResponse = await fetch(
        `${baseUrl}/api/tasks/${created.data.id}`,
        {
            method: "PATCH",
            headers: jsonAuthHeaders(),
            body: JSON.stringify({ description: "  Updated description  " })
        }
    );

    assert.equal(updateResponse.status, 200);

    const updated = (await updateResponse.json()) as {
        data: { description: string };
    };

    assert.equal(updated.data.description, "Updated description");

    const updateExtraResponse = await fetch(
        `${baseUrl}/api/tasks/${created.data.id}`,
        {
            method: "PATCH",
            headers: jsonAuthHeaders(),
            body: JSON.stringify({ title: "Changed", id: 99 })
        }
    );

    assert.equal(updateExtraResponse.status, 400);

    const createExtraResponse = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: jsonAuthHeaders(),
        body: JSON.stringify({
            title: "Another task",
            description: "Another description",
            completed: false,
            id: 99
        })
    });

    assert.equal(createExtraResponse.status, 400);
});

test("task routes require a valid bearer token", async () => {
    for (const [method, path] of [
        ["GET", "/api/tasks"],
        ["GET", "/api/tasks/1"],
        ["PATCH", "/api/tasks/1"],
        ["DELETE", "/api/tasks/1"]
    ] as const) {
        const response = await fetch(`${baseUrl}${path}`, { method });

        assert.equal(response.status, 401, `${method} ${path}`);
        assert.deepEqual(await response.json(), {
            success: false,
            message: "Unauthorized"
        });
    }

    const invalidTokenResponse = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
            "content-type": "application/json",
            authorization: "Bearer invalid.token.here"
        },
        body: JSON.stringify({
            title: "Task",
            description: "Description",
            completed: false
        })
    });

    assert.equal(invalidTokenResponse.status, 401);
    assert.deepEqual(await invalidTokenResponse.json(), {
        success: false,
        message: "Unauthorized"
    });
});

test("tasks are scoped to their owner and other users get 404", async () => {
    const createTask = async (userId: number, title: string) => {
        const response = await fetch(`${baseUrl}/api/tasks`, {
            method: "POST",
            headers: jsonAuthHeaders(userId),
            body: JSON.stringify({
                title,
                description: `${title} description`,
                completed: false
            })
        });

        assert.equal(response.status, 201);

        return (await response.json()) as {
            data: {
                id: number;
                title: string;
                description: string;
                completed: boolean;
            };
        };
    };

    const aliceTask = await createTask(1, "Alice task");
    await createTask(2, "Bob task 1");
    await createTask(2, "Bob task 2");

    // Owner is stored from the token, while the public Task hides userId.
    const stored = await TaskModel.findOne({ id: aliceTask.data.id }).lean();
    assert.equal(stored?.userId, 1);
    assert.equal("userId" in aliceTask.data, false);

    const aliceListResponse = await fetch(`${baseUrl}/api/tasks`, {
        headers: authHeaders(1)
    });
    assert.equal(aliceListResponse.status, 200);
    const aliceList = (await aliceListResponse.json()) as {
        data: Array<{ title: string }>;
        pagination: { total: number; totalPages: number };
    };
    assert.deepEqual(aliceList.data.map((task) => task.title), ["Alice task"]);
    assert.equal(aliceList.pagination.total, 1);
    assert.equal(aliceList.pagination.totalPages, 1);

    const bobListResponse = await fetch(`${baseUrl}/api/tasks`, {
        headers: authHeaders(2)
    });
    assert.equal(bobListResponse.status, 200);
    const bobList = (await bobListResponse.json()) as {
        data: Array<{ title: string }>;
        pagination: { total: number; totalPages: number };
    };
    assert.deepEqual(bobList.data.map((task) => task.title), [
        "Bob task 1",
        "Bob task 2"
    ]);
    assert.equal(bobList.pagination.total, 2);
    assert.equal(bobList.pagination.totalPages, 1);

    // Bob cannot read, update, or delete Alice's task.
    const bobGet = await fetch(`${baseUrl}/api/tasks/${aliceTask.data.id}`, {
        headers: authHeaders(2)
    });
    assert.equal(bobGet.status, 404);
    assert.deepEqual(await bobGet.json(), {
        success: false,
        message: "Task not found"
    });

    const bobPatch = await fetch(`${baseUrl}/api/tasks/${aliceTask.data.id}`, {
        method: "PATCH",
        headers: jsonAuthHeaders(2),
        body: JSON.stringify({ title: "Hacked" })
    });
    assert.equal(bobPatch.status, 404);
    assert.deepEqual(await bobPatch.json(), {
        success: false,
        message: "Task not found"
    });

    const bobDelete = await fetch(`${baseUrl}/api/tasks/${aliceTask.data.id}`, {
        method: "DELETE",
        headers: authHeaders(2)
    });
    assert.equal(bobDelete.status, 404);
    assert.deepEqual(await bobDelete.json(), {
        success: false,
        message: "Task not found"
    });

    // Alice's task is unchanged and she can still update and delete it.
    const aliceGet = await fetch(`${baseUrl}/api/tasks/${aliceTask.data.id}`, {
        headers: authHeaders(1)
    });
    assert.equal(aliceGet.status, 200);
    assert.deepEqual(await aliceGet.json(), {
        success: true,
        data: {
            id: aliceTask.data.id,
            title: "Alice task",
            description: "Alice task description",
            completed: false
        }
    });

    const alicePatch = await fetch(`${baseUrl}/api/tasks/${aliceTask.data.id}`, {
        method: "PATCH",
        headers: jsonAuthHeaders(1),
        body: JSON.stringify({ completed: true })
    });
    assert.equal(alicePatch.status, 200);

    const aliceDelete = await fetch(`${baseUrl}/api/tasks/${aliceTask.data.id}`, {
        method: "DELETE",
        headers: authHeaders(1)
    });
    assert.equal(aliceDelete.status, 200);

    const afterDelete = await fetch(`${baseUrl}/api/tasks/${aliceTask.data.id}`, {
        headers: authHeaders(1)
    });
    assert.equal(afterDelete.status, 404);
});

test("task body cannot set or change userId", async () => {
    const spoofCreate = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: jsonAuthHeaders(1),
        body: JSON.stringify({
            title: "Spoofed task",
            description: "Trying to assign another owner",
            completed: false,
            userId: 2
        })
    });
    assert.equal(spoofCreate.status, 400);
    assert.deepEqual(await spoofCreate.json(), {
        success: false,
        message: "Invalid task data"
    });

    const createResponse = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: jsonAuthHeaders(1),
        body: JSON.stringify({
            title: "Normal task",
            description: "Owned by user 1",
            completed: false
        })
    });
    assert.equal(createResponse.status, 201);
    const created = (await createResponse.json()) as {
        data: { id: number };
    };

    const spoofPatch = await fetch(`${baseUrl}/api/tasks/${created.data.id}`, {
        method: "PATCH",
        headers: jsonAuthHeaders(1),
        body: JSON.stringify({ title: "Changed", userId: 2 })
    });
    assert.equal(spoofPatch.status, 400);
    assert.deepEqual(await spoofPatch.json(), {
        success: false,
        message: "Invalid update data"
    });

    const stored = await TaskModel.findOne({ id: created.data.id }).lean();
    assert.equal(stored?.userId, 1);
    assert.equal(stored?.title, "Normal task");
});

test("invalid and missing task IDs return JSON errors", async () => {
    const invalidResponse = await fetch(`${baseUrl}/api/tasks/abc`, {
        headers: authHeaders()
    });

    assert.equal(invalidResponse.status, 400);
    assert.deepEqual(await invalidResponse.json(), {
        success: false,
        message: "Invalid task ID"
    });

    const missingResponse = await fetch(`${baseUrl}/api/tasks/999`, {
        headers: authHeaders()
    });

    assert.equal(missingResponse.status, 404);
    assert.deepEqual(await missingResponse.json(), {
        success: false,
        message: "Task not found"
    });
});

test("malformed JSON and unknown routes return JSON errors", async () => {
    const malformedResponse = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: jsonAuthHeaders(),
        body: "{bad"
    });

    assert.equal(malformedResponse.status, 400);
    assert.deepEqual(await malformedResponse.json(), {
        success: false,
        message: "Invalid JSON body"
    });

    const unknownResponse = await fetch(`${baseUrl}/not-a-route`);

    assert.equal(unknownResponse.status, 404);
    assert.deepEqual(await unknownResponse.json(), {
        success: false,
        message: "Route not found"
    });
});

test("sets security headers and allows CORS only for configured origins", async () => {
    // helmet sets browser protection headers on every response.
    const response = await fetch(`${baseUrl}/`, {
        headers: { origin: "http://localhost:3000" }
    });

    assert.equal(response.status, 200);
    assert.equal(
        response.headers.get("x-content-type-options"),
        "nosniff"
    );
    assert.ok(response.headers.get("x-frame-options"));
    assert.equal(response.headers.get("content-security-policy"), null);

    // The frontend origin from CLIENT_URL is allowed...
    assert.equal(
        response.headers.get("access-control-allow-origin"),
        "http://localhost:3000"
    );

    // ...while any other origin gets no CORS header and browsers block it.
    const blockedResponse = await fetch(`${baseUrl}/`, {
        headers: { origin: "http://evil.example" }
    });

    assert.equal(blockedResponse.status, 200);
    assert.equal(blockedResponse.headers.get("access-control-allow-origin"), null);

    // Preflight OPTIONS from the allowed origin succeeds.
    const preflightResponse = await fetch(`${baseUrl}/api/tasks`, {
        method: "OPTIONS",
        headers: {
            origin: "http://localhost:3000",
            "access-control-request-method": "POST"
        }
    });

    assert.equal(preflightResponse.status, 204);
    assert.equal(
        preflightResponse.headers.get("access-control-allow-origin"),
        "http://localhost:3000"
    );
});

test("rejects JSON bodies larger than the 10kb limit with 413", async () => {
    const oversizedResponse = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: jsonAuthHeaders(),
        body: JSON.stringify({
            title: "x".repeat(11 * 1024),
            description: "Way over the limit",
            completed: false
        })
    });

    assert.equal(oversizedResponse.status, 413);
    assert.deepEqual(await oversizedResponse.json(), {
        success: false,
        message: "Request body too large"
    });

    // Small bodies keep flowing normally after the rejection.
    const normalResponse = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: jsonAuthHeaders(),
        body: JSON.stringify({
            title: "Small task",
            description: "Under the limit",
            completed: false
        })
    });

    assert.equal(normalResponse.status, 201);
});

test("serves the OpenAPI spec and Swagger UI", async () => {
    const specResponse = await fetch(`${baseUrl}/openapi.json`);
    assert.equal(specResponse.status, 200);

    const spec = (await specResponse.json()) as {
        paths: Record<string, unknown>;
    };
    assert.ok(spec.paths["/api/tasks"]);
    assert.ok(spec.paths["/api/tasks/{id}"]);

    const docsResponse = await fetch(`${baseUrl}/docs/`);
    assert.equal(docsResponse.status, 200);
    assert.match(docsResponse.headers.get("content-type") ?? "", /text\/html/);

    const html = await docsResponse.text();
    assert.match(html, /Swagger UI/);
});

test("unexpected storage errors return JSON 500 without leaking details", async () => {
    const originalError = console.error;
    console.error = () => {};
    // Temporarily make TaskModel.find throw to simulate a database failure.
    const findMock = mock.method(TaskModel, "find", () => {
        throw new Error("database credentials leaked");
    });

    try {
        const response = await fetch(`${baseUrl}/api/tasks`, {
            headers: authHeaders()
        });

        assert.equal(response.status, 500);
        assert.deepEqual(await response.json(), {
            success: false,
            message: "Internal server error"
        });
    } finally {
        findMock.mock.restore();
        console.error = originalError;
    }
});
