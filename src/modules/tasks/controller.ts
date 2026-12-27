import type { Request, Response } from "express";
import { taskService } from "./service.ts";
import type { CreateTaskInput, UpdateTaskInput } from "./types.ts";
async function getAllTasks(
    _req: Request,
    res: Response
): Promise<void> {
    const tasks = await taskService.getAllTasks();

    res.status(200).json({
        success: true,
        data: tasks
    });
}
async function getTaskById(
    req: Request,
    res: Response
): Promise<void> {
    const id = Number(req.params.id);

    // Validate task ID
    if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({
            success: false,
            message: "Invalid task ID"
        });
        return;
    }

    const task = await taskService.getTaskById(id);

    // Check if task exists
    if (!task) {
        res.status(404).json({
            success: false,
            message: "Task not found"
        });
        return;
    }

    res.status(200).json({
        success: true,
        data: task
    });
}
async function createTask(
    req: Request<{}, {}, CreateTaskInput>,
    res: Response
): Promise<void> {
    const { title, description, completed } = req.body;

    // Basic request validation
    if (
        typeof title !== "string" ||
        !title.trim() ||
        typeof description !== "string" ||
        typeof completed !== "boolean"
    ) {
        res.status(400).json({
            success: false,
            message: "Invalid task data"
        });
        return;
    }

    const newTask = await taskService.createTask({
        title: title.trim(),
        description: description.trim(),
        completed
    });

    res.status(201).json({
        success: true,
        message: "Task created successfully",
        data: newTask
    });
}
async function updateTask(
    req: Request<{ id: string }, {}, UpdateTaskInput>,
    res: Response
): Promise<void> {
    const id = Number(req.params.id);

    // Validate task ID
    if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({
            success: false,
            message: "Invalid task ID"
        });
        return;
    }

    const input = req.body;

    // Validate request body
    const allowedFields = ["title", "description", "completed"];

    if (
        !input ||
        typeof input !== "object" ||
        Array.isArray(input) ||
        Object.keys(input).length === 0 ||
        Object.keys(input).some((key) => !allowedFields.includes(key))
    ) {
        res.status(400).json({
            success: false,
            message: "Invalid update data"
        });
        return;
    }

    if (
        (input.title !== undefined &&
            (typeof input.title !== "string" || !input.title.trim())) ||
        (input.description !== undefined &&
            typeof input.description !== "string") ||
        (input.completed !== undefined &&
            typeof input.completed !== "boolean")
    ) {
        res.status(400).json({
            success: false,
            message: "Invalid field values"
        });
        return;
    }

    const updateInput: UpdateTaskInput = {};

    if (input.title !== undefined) {
        updateInput.title = input.title.trim();
    }

    if (input.description !== undefined) {
        updateInput.description = input.description;
    }

    if (input.completed !== undefined) {
        updateInput.completed = input.completed;
    }

    const updatedTask = await taskService.updateTask(id, updateInput);

    if (!updatedTask) {
        res.status(404).json({
            success: false,
            message: "Task not found"
        });
        return;
    }

    res.status(200).json({
        success: true,
        message: "Task updated successfully",
        data: updatedTask
    });
}
async function deleteTask(
    req: Request<{ id: string }>,
    res: Response
): Promise<void> {
    const id = Number(req.params.id);

    // Validate task ID
    if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({
            success: false,
            message: "Invalid task ID"
        });
        return;
    }

    const deletedTask = await taskService.deleteTask(id);

    // Check if task exists
    if (!deletedTask) {
        res.status(404).json({
            success: false,
            message: "Task not found"
        });
        return;
    }

    res.status(200).json({
        success: true,
        message: "Task deleted successfully",
        data: deletedTask
    });
}








export const taskController = {
    getAllTasks,
    getTaskById,
    createTask,
    updateTask,
    deleteTask
};