import type { CreateTaskInput, UpdateTaskInput } from "./types.ts";

const ALLOWED_FIELDS = ["title", "description", "completed"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyAllowedFields(input: Record<string, unknown>): boolean {
    return Object.keys(input).every((key) =>
        (ALLOWED_FIELDS as readonly string[]).includes(key)
    );
}

export function parseTaskId(raw: unknown): number | null {
    if (typeof raw !== "string") {
        return null;
    }

    const id = Number(raw);

    return Number.isInteger(id) && id > 0 ? id : null;
}

export function parseCreateTaskInput(body: unknown): CreateTaskInput | null {
    if (!isRecord(body) || !hasOnlyAllowedFields(body)) {
        return null;
    }

    const { title, description, completed } = body;

    if (
        typeof title !== "string" ||
        !title.trim() ||
        typeof description !== "string" ||
        typeof completed !== "boolean"
    ) {
        return null;
    }

    return {
        title: title.trim(),
        description: description.trim(),
        completed
    };
}

export function parseUpdateTaskInput(body: unknown): UpdateTaskInput | null {
    if (
        !isRecord(body) ||
        !hasOnlyAllowedFields(body) ||
        Object.keys(body).length === 0
    ) {
        return null;
    }

    const input: UpdateTaskInput = {};

    if (body.title !== undefined) {
        if (typeof body.title !== "string" || !body.title.trim()) {
            return null;
        }
        input.title = body.title.trim();
    }

    if (body.description !== undefined) {
        if (typeof body.description !== "string") {
            return null;
        }
        input.description = body.description.trim();
    }

    if (body.completed !== undefined) {
        if (typeof body.completed !== "boolean") {
            return null;
        }
        input.completed = body.completed;
    }

    return input;
}
