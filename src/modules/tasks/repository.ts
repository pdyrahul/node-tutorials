import type { QueryFilter } from "mongoose";
import { nextSequence } from "../shared/counter.ts";
import { TaskModel } from "./model.ts";
import type {
    CreateTaskInput,
    Task,
    TaskListQuery,
    TaskRecord,
    UpdateTaskInput
} from "./types.ts";

// Repository is the only layer that talks to MongoDB.
// It returns plain Task objects without Mongoose internals like _id or __v.
const TASK_COUNTER_ID = "tasks";

// Keep only the fields that belong to the public Task shape (owner stays internal).
function toTask(task: TaskRecord): Task {
    return {
        id: task.id,
        title: task.title,
        description: task.description,
        completed: task.completed
    };
}

// User input is matched literally, so regex metacharacters like . * + ? are escaped.
function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// .lean() returns plain objects instead of hydrated Mongoose documents.
// Search/filter apply before pagination so total reflects the filtered result set.
async function findPage(
    userId: number,
    query: TaskListQuery
): Promise<{ tasks: Task[]; total: number }> {
    const skip = (query.page - 1) * query.limit;
    const filter: QueryFilter<TaskRecord> = { userId };

    if (query.completed !== undefined) {
        filter.completed = query.completed;
    }

    if (query.search) {
        const pattern = new RegExp(escapeRegex(query.search), "i");
        filter.$or = [{ title: pattern }, { description: pattern }];
    }

    // Whitelisted sort field; id tie-breaker keeps pagination stable across pages.
    const direction = query.order === "asc" ? 1 : -1;
    const sort: Record<string, 1 | -1> = { [query.sort]: direction };

    if (query.sort !== "id") {
        sort.id = 1;
    }

    const [tasks, total] = await Promise.all([
        TaskModel.find(filter)
            .sort(sort)
            .skip(skip)
            .limit(query.limit)
            .lean(),
        TaskModel.countDocuments(filter)
    ]);

    return {
        tasks: tasks.map(toTask),
        total
    };
}

async function findById(userId: number, id: number): Promise<Task | undefined> {
    // Mongoose returns null when nothing matches; the controller expects undefined.
    const task = await TaskModel.findOne({ id, userId }).lean();

    return task ? toTask(task) : undefined;
}

async function create(userId: number, input: CreateTaskInput): Promise<Task> {
    // Reserve the next id, then insert the already-validated task fields.
    const task = await TaskModel.create({
        id: await nextSequence(TASK_COUNTER_ID),
        userId,
        ...input
    });

    return toTask(task);
}

async function update(
    userId: number,
    id: number,
    input: UpdateTaskInput
): Promise<Task | undefined> {
    // The { id, userId } filter prevents updating another user's task.
    // returnDocument: "after" returns the updated task; runValidators applies schema rules.
    const task = await TaskModel.findOneAndUpdate(
        { id, userId },
        { $set: input },
        { returnDocument: "after", runValidators: true }
    ).lean();

    return task ? toTask(task) : undefined;
}

async function deleteById(userId: number, id: number): Promise<Task | undefined> {
    // Returns the deleted task, or null if this user has no task with this id.
    const task = await TaskModel.findOneAndDelete({ id, userId }).lean();

    return task ? toTask(task) : undefined;
}

// Export one object so controllers call taskRepository.<method>().
export const taskRepository = {
    findPage,
    findById,
    create,
    update,
    deleteById
};
