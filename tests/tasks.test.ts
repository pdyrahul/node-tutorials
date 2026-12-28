// Integration tests boot the real Express app against an in-memory MongoDB.
// Validation unit tests run in the same file alongside the HTTP tests.
import test, { after, before, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../src/app.ts";
import { connectDB, disconnectDB } from "../src/config/db.ts";
import { CounterModel, TaskModel } from "../src/modules/tasks/model.ts";
import {
    parseCreateTaskInput,
    parsePaginationQuery,
    parseTaskId,
    parseUpdateTaskInput
} from "../src/modules/tasks/validation.ts";

let server: Server | undefined;
let baseUrl = "";
let mongoServer: MongoMemoryServer | undefined;

// Start isolated MongoDB, connect Mongoose, then listen on an ephemeral port.
before(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri("tasks_test");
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

test("parsePaginationQuery applies defaults and validates page and limit", () => {
    assert.deepEqual(parsePaginationQuery({}), { page: 1, limit: 20 });
    assert.deepEqual(parsePaginationQuery({ page: "2", limit: "10" }), {
        page: 2,
        limit: 10
    });
    assert.deepEqual(parsePaginationQuery({ limit: "100" }), {
        page: 1,
        limit: 100
    });

    assert.equal(parsePaginationQuery({ page: "0" }), null);
    assert.equal(parsePaginationQuery({ page: "-1" }), null);
    assert.equal(parsePaginationQuery({ page: "1.5" }), null);
    assert.equal(parsePaginationQuery({ page: "abc" }), null);
    assert.equal(parsePaginationQuery({ page: "" }), null);
    assert.equal(parsePaginationQuery({ limit: "0" }), null);
    assert.equal(parsePaginationQuery({ limit: "101" }), null);
    assert.equal(parsePaginationQuery({ page: ["1", "2"] }), null);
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

    assert.deepEqual(
        parseUpdateTaskInput({ description: "  Updated text  " }),
        { description: "Updated text" }
    );

    assert.equal(
        parseUpdateTaskInput({ description: "Updated text", id: 99 }),
        null
    );

    assert.equal(parseUpdateTaskInput({}), null);
});

test("POST assigns incrementing IDs and GET lists persisted tasks", async () => {
    const createTask = async (title: string) => {
        const response = await fetch(`${baseUrl}/api/tasks`, {
            method: "POST",
            headers: { "content-type": "application/json" },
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

    const listResponse = await fetch(`${baseUrl}/api/tasks`);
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
    const emptyResponse = await fetch(`${baseUrl}/api/tasks`);
    assert.equal(emptyResponse.status, 200);
    assert.deepEqual(await emptyResponse.json(), {
        success: true,
        data: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 }
    });

    for (let index = 1; index <= 5; index += 1) {
        const createResponse = await fetch(`${baseUrl}/api/tasks`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                title: `Task ${index}`,
                description: `Task ${index} description`,
                completed: false
            })
        });

        assert.equal(createResponse.status, 201);
    }

    const pageResponse = await fetch(`${baseUrl}/api/tasks?page=2&limit=2`);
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

    const invalidPageResponse = await fetch(`${baseUrl}/api/tasks?page=0`);
    assert.equal(invalidPageResponse.status, 400);
    assert.deepEqual(await invalidPageResponse.json(), {
        success: false,
        message: "Invalid pagination parameters"
    });

    const invalidLimitResponse = await fetch(`${baseUrl}/api/tasks?limit=101`);
    assert.equal(invalidLimitResponse.status, 400);
    assert.deepEqual(await invalidLimitResponse.json(), {
        success: false,
        message: "Invalid pagination parameters"
    });
});

test("POST and PATCH both trim description and reject extra fields", async () => {
    const createResponse = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "content-type": "application/json" },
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
            headers: { "content-type": "application/json" },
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
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ title: "Changed", id: 99 })
        }
    );

    assert.equal(updateExtraResponse.status, 400);

    const createExtraResponse = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            title: "Another task",
            description: "Another description",
            completed: false,
            id: 99
        })
    });

    assert.equal(createExtraResponse.status, 400);
});

test("invalid and missing task IDs return JSON errors", async () => {
    const invalidResponse = await fetch(`${baseUrl}/api/tasks/abc`);

    assert.equal(invalidResponse.status, 400);
    assert.deepEqual(await invalidResponse.json(), {
        success: false,
        message: "Invalid task ID"
    });

    const missingResponse = await fetch(`${baseUrl}/api/tasks/999`);

    assert.equal(missingResponse.status, 404);
    assert.deepEqual(await missingResponse.json(), {
        success: false,
        message: "Task not found"
    });
});

test("malformed JSON and unknown routes return JSON errors", async () => {
    const malformedResponse = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "content-type": "application/json" },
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
        const response = await fetch(`${baseUrl}/api/tasks`);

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
