import { CounterModel, TaskModel } from "./model.ts";
import type { CreateTaskInput, Task, UpdateTaskInput } from "./types.ts";

// Repository is the only layer that talks to MongoDB.
// It returns plain Task objects without Mongoose internals like _id or __v.
const TASK_COUNTER_ID = "tasks";

// Keep only the fields that belong to the public Task shape.
function toTask(task: Task): Task {
    return {
        id: task.id,
        title: task.title,
        description: task.description,
        completed: task.completed
    };
}

// Atomically reserve the next numeric task ID.
// $inc runs inside MongoDB, so two concurrent requests cannot get the same ID.
async function nextTaskId(): Promise<number> {
    const counter = await CounterModel.findOneAndUpdate(
        { _id: TASK_COUNTER_ID },
        { $inc: { seq: 1 } },
        // Create the counter on first use and return it after incrementing.
        { returnDocument: "after", upsert: true }
    ).lean();

    if (!counter) {
        throw new Error("Failed to generate task ID");
    }

    return counter.seq;
}

// .lean() returns plain objects instead of hydrated Mongoose documents.
// Sorting by id keeps pages stable; skip/limit prevents loading the whole collection.
async function findPage(
    page: number,
    limit: number
): Promise<{ tasks: Task[]; total: number }> {
    const skip = (page - 1) * limit;

    const [tasks, total] = await Promise.all([
        TaskModel.find().sort({ id: 1 }).skip(skip).limit(limit).lean(),
        TaskModel.countDocuments()
    ]);

    return {
        tasks: tasks.map(toTask),
        total
    };
}

async function findById(id: number): Promise<Task | undefined> {
    // Mongoose returns null when nothing matches; the controller expects undefined.
    const task = await TaskModel.findOne({ id }).lean();

    return task ? toTask(task) : undefined;
}

async function create(input: CreateTaskInput): Promise<Task> {
    // Reserve the next id, then insert the already-validated task fields.
    const task = await TaskModel.create({
        id: await nextTaskId(),
        ...input
    });

    return toTask(task);
}

async function update(
    id: number,
    input: UpdateTaskInput
): Promise<Task | undefined> {
    // $set updates only the supplied fields.
    // returnDocument: "after" returns the updated task; runValidators applies schema rules.
    const task = await TaskModel.findOneAndUpdate(
        { id },
        { $set: input },
        { returnDocument: "after", runValidators: true }
    ).lean();

    return task ? toTask(task) : undefined;
}

async function deleteById(id: number): Promise<Task | undefined> {
    // Returns the deleted task, or null if no task has this id.
    const task = await TaskModel.findOneAndDelete({ id }).lean();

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
