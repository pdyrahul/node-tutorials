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

// Whitelisted fields clients may sort the task list by.
export type TaskSortField = "id" | "title" | "completed";

// Sort direction for the task list.
export type SortOrder = "asc" | "desc";

// Validated query parameters for GET /api/tasks.
export interface TaskListQuery {
    page: number;
    limit: number;
    search?: string;
    completed?: boolean;
    sort: TaskSortField;
    order: SortOrder;
}
