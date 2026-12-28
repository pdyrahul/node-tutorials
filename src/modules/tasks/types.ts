// Shape returned by the API and stored in the MongoDB tasks collection.
export interface Task {
    id: number;
    title: string;
    description: string;
    completed: boolean;
}

// POST input: the server generates id, so clients send the other fields.
export type CreateTaskInput = Omit<Task, "id">;

// PATCH input: any subset of editable fields is allowed.
export type UpdateTaskInput = Partial<CreateTaskInput>;

// Validated pagination parameters for GET /api/tasks.
export interface PaginationParams {
    page: number;
    limit: number;
}
