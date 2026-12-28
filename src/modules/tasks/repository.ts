import { nextSequence } from "../shared/counter.ts";
import { TaskModel } from "./model.ts";
import type { CreateTaskInput, Task, TaskRecord, UpdateTaskInput } from "./types.ts";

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

// .lean() returns plain objects instead of hydrated Mongoose documents.
// Sorting by id keeps pages stable; skip/limit prevents loading the whole collection.
async function findPage(
    userId: number,
    page: number,
    limit: number
): Promise<{ tasks: Task[]; total: number }> {
    const skip = (page - 1) * limit;
    const filter = { userId };

    const [tasks, total] = await Promise.all([
        TaskModel.find(filter).sort({ id: 1 }).skip(skip).limit(limit).lean(),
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
