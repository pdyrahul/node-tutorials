import { taskRepository } from "./repository.ts";
import type { Task ,CreateTaskInput,UpdateTaskInput } from "./types.ts";

function getAllTasks(): Promise<Task[]> {
    return taskRepository.findAll();
}

function getTaskById(id: number): Promise<Task | undefined> {
    return taskRepository.findById(id);
}

function createTask(input: CreateTaskInput): Promise<Task> {
    return taskRepository.create(input);
}
function updateTask(
    id: number,
    input: UpdateTaskInput
): Promise<Task | undefined> {
    return taskRepository.update(id, input);
}

function deleteTask(id: number): Promise<Task | undefined> {
    return taskRepository.deleteById(id);
}




export const taskService = {
    getAllTasks,
    getTaskById,
    createTask,
    updateTask,
    deleteTask
};