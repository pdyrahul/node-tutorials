// Public shape returned by the API and stored in the MongoDB tasks collection.
export interface Task {
    id: number;
    title: string;
    description: string;
    completed: boolean;
}

// Stored shape adds the owner; userId is derived from the JWT, never the body.
export interface TaskRecord extends Task {
    userId: number;
}

// POST input: the server generates id and derives userId from the access token.
export type CreateTaskInput = Omit<Task, "id">;

// PATCH input: any subset of editable fields is allowed.
export type UpdateTaskInput = Partial<CreateTaskInput>;

// Validated pagination parameters for GET /api/tasks.
export interface PaginationParams {
    page: number;
    limit: number;
}
