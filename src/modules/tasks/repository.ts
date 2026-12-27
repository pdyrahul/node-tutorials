import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Task , CreateTaskInput,UpdateTaskInput } from "./types.ts";

function getTasksFilePath(): string {
    return (
        process.env.TASKS_FILE ??
        resolve(process.cwd(), "src/data/task.json")
    );
}

async function findAll(): Promise<Task[]> {
    const fileContent = await readFile(getTasksFilePath(), "utf-8");

    return JSON.parse(fileContent) as Task[];
}
async function findById(id: number): Promise<Task | undefined> {
    const tasks = await findAll();

    return tasks.find((task) => task.id === id);
}
async function create(input: CreateTaskInput): Promise<Task> {
    const tasks = await findAll();

    // Generate next available ID
    const nextId = tasks.reduce(
        (maxId, task) => Math.max(maxId, task.id),
        0
    ) + 1;

    const newTask: Task = {
        id: nextId,
        ...input
    };

    tasks.push(newTask);

    // Save updated tasks into JSON file
    await writeFile(
        getTasksFilePath(),
        JSON.stringify(tasks, null, 2),
        "utf-8"
    );

    return newTask;
}
async function update(
    id: number,
    input: UpdateTaskInput
): Promise<Task | undefined> {
    const tasks = await findAll();

    const taskIndex = tasks.findIndex(
        (task) => task.id === id
    );

    // Return undefined if task doesn't exist
    if (taskIndex === -1) {
        return undefined;
    }

    // Merge existing task with updated fields
    const updatedTask = {
        ...tasks[taskIndex],
        ...input
    };

    tasks[taskIndex] = updatedTask;

    // Persist updated data
    await writeFile(
        getTasksFilePath(),
        JSON.stringify(tasks, null, 2),
        "utf-8"
    );

    return updatedTask;
}
async function deleteById(id: number): Promise<Task | undefined> {
    const tasks = await findAll();

    const taskIndex = tasks.findIndex(
        (task) => task.id === id
    );

    if (taskIndex === -1) {
        return undefined;
    }

    const [deletedTask] = tasks.splice(taskIndex, 1);

    await writeFile(
        getTasksFilePath(),
        JSON.stringify(tasks, null, 2),
        "utf-8"
    );

    return deletedTask;
}

export const taskRepository = {
    findAll,
    findById,
    create,
    update,
    deleteById
};

