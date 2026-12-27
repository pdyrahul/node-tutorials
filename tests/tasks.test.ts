import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import app from "../src/app.ts";
import {
    parseCreateTaskInput,
    parseTaskId,
    parseUpdateTaskInput
} from "../src/modules/tasks/validation.ts";

const SEED_TASKS = [
    {
        id: 1,
        title: "Seed task",
        description: "Seed description",
        completed: false
    }
];

let server: Server | undefined;
let baseUrl = "";
let tempDir = "";
let tasksFile = "";

before(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "tasks-api-"));
    tasksFile = join(tempDir, "tasks.json");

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
    process.env.TASKS_FILE = tasksFile;
    await writeFile(
        tasksFile,
        JSON.stringify(SEED_TASKS, null, 2),
        "utf-8"
    );
});

after(async () => {
    if (server) {
        await new Promise<void>((resolve, reject) => {
            server?.close((err) => (err ? reject(err) : resolve()));
        });
    }

    delete process.env.TASKS_FILE;
    await rm(tempDir, { recursive: true, force: true });
});

test("parseTaskId accepts positive integers only", () => {
    assert.equal(parseTaskId("2"), 2);
    assert.equal(parseTaskId("0"), null);
    assert.equal(parseTaskId("-1"), null);
    assert.equal(parseTaskId("1.5"), null);
    assert.equal(parseTaskId("abc"), null);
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

test("unexpected storage errors return JSON 500 without leaking details", async () => {
    const originalError = console.error;
    console.error = () => {};

    try {
        process.env.TASKS_FILE = join(tempDir, "missing.json");

        const response = await fetch(`${baseUrl}/api/tasks`);

        assert.equal(response.status, 500);
        assert.deepEqual(await response.json(), {
            success: false,
            message: "Internal server error"
        });
    } finally {
        console.error = originalError;
    }
});
