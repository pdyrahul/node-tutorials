// Validation boundary: raw request data is unknown until checked here.
// Parsers return clean typed input or null; controllers translate null into HTTP 400.
import type { CreateTaskInput, PaginationParams, UpdateTaskInput } from "./types.ts";

// Fields a client may send. The server generates id, so clients cannot set it.
const ALLOWED_FIELDS = ["title", "description", "completed"] as const;

// Pagination defaults keep list responses small; limit is capped for safety.
export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

// Reject null and arrays, which typeof also reports as "object".
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Reject unknown keys instead of silently ignoring them.
function hasOnlyAllowedFields(input: Record<string, unknown>): boolean {
    return Object.keys(input).every((key) =>
        (ALLOWED_FIELDS as readonly string[]).includes(key)
    );
}

// URL params arrive as strings; accept only positive whole numbers.
export function parseTaskId(raw: unknown): number | null {
    if (typeof raw !== "string") {
        return null;
    }

    const id = Number(raw);

    return Number.isInteger(id) && id > 0 ? id : null;
}

// Query strings are strict: only plain digits are accepted for pagination.
function parsePositiveInteger(raw: unknown): number | null {
    if (typeof raw !== "string" || !/^\d+$/.test(raw)) {
        return null;
    }

    const value = Number(raw);

    return Number.isSafeInteger(value) && value > 0 ? value : null;
}

// GET /api/tasks query validation: page defaults to 1, limit defaults to 20.
export function parsePaginationQuery(query: {
    page?: unknown;
    limit?: unknown;
}): PaginationParams | null {
    const page =
        query.page === undefined ? DEFAULT_PAGE : parsePositiveInteger(query.page);
    const limit =
        query.limit === undefined ? DEFAULT_LIMIT : parsePositiveInteger(query.limit);

    if (page === null || limit === null || limit > MAX_LIMIT) {
        return null;
    }

    return { page, limit };
}

// POST requires all editable fields; title must contain non-whitespace text.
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

    // Normalize strings before they reach the repository/model.
    return {
        title: title.trim(),
        description: description.trim(),
        completed
    };
}

// PATCH requires at least one allowed field and validates only fields that were sent.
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
