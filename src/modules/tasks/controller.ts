// HTTP layer: validates input, calls the repository, and builds JSON responses.
// Controllers never talk to MongoDB directly. If a repository call throws,
// Express 5 forwards the rejected promise to the app-level error handler.
import type { Request, Response } from "express";
import { taskRepository } from "./repository.ts";
import {
    parseCreateTaskInput,
    parsePaginationQuery,
    parseTaskId,
    parseUpdateTaskInput
} from "./validation.ts";

// Routes already run requireAuth; this guard keeps handlers safe if reused.
function getAuthenticatedUserId(req: Request, res: Response): number | undefined {
    if (req.userId === undefined) {
        res.status(401).json({
            success: false,
            message: "Unauthorized"
        });
        return undefined;
    }

    return req.userId;
}

// GET /api/tasks - return one page of the current user's tasks.
async function getAllTasks(req: Request, res: Response): Promise<void> {
    const userId = getAuthenticatedUserId(req, res);

    if (userId === undefined) {
        return;
    }

    const pagination = parsePaginationQuery(req.query);

    if (!pagination) {
        res.status(400).json({
            success: false,
            message: "Invalid pagination parameters"
        });
        return;
    }

    const { tasks, total } = await taskRepository.findPage(
        userId,
        pagination.page,
        pagination.limit
    );

    res.status(200).json({
        success: true,
        data: tasks,
        pagination: {
            page: pagination.page,
            limit: pagination.limit,
            total,
            totalPages: Math.ceil(total / pagination.limit)
        }
    });
}

// GET /api/tasks/:id - validate the id, then return the matching owned task.
async function getTaskById(req: Request, res: Response): Promise<void> {
    const userId = getAuthenticatedUserId(req, res);

    if (userId === undefined) {
        return;
    }

    // parseTaskId returns null for non-positive or non-integer values.
    const id = parseTaskId(req.params.id);

    if (id === null) {
        res.status(400).json({
            success: false,
            message: "Invalid task ID"
        });
        return;
    }

    const task = await taskRepository.findById(userId, id);

    // Missing task and another user's task both return 404.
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

// POST /api/tasks - validate the body and create a task for the current user.
async function createTask(req: Request, res: Response): Promise<void> {
    const userId = getAuthenticatedUserId(req, res);

    if (userId === undefined) {
        return;
    }

    // Shared validation trims strings and rejects missing or unknown fields
    // (including any attempt to spoof userId).
    const input = parseCreateTaskInput(req.body);

    if (!input) {
        res.status(400).json({
            success: false,
            message: "Invalid task data"
        });
        return;
    }

    const newTask = await taskRepository.create(userId, input);

    // 201 means a new resource was created.
    res.status(201).json({
        success: true,
        message: "Task created successfully",
        data: newTask
    });
}

// PATCH /api/tasks/:id - update only the fields sent in the body.
async function updateTask(req: Request, res: Response): Promise<void> {
    const userId = getAuthenticatedUserId(req, res);

    if (userId === undefined) {
        return;
    }

    const id = parseTaskId(req.params.id);

    if (id === null) {
        res.status(400).json({
            success: false,
            message: "Invalid task ID"
        });
        return;
    }

    // PATCH requires at least one allowed field and rejects unknown fields.
    const input = parseUpdateTaskInput(req.body);

    if (!input) {
        res.status(400).json({
            success: false,
            message: "Invalid update data"
        });
        return;
    }

    const updatedTask = await taskRepository.update(userId, id, input);

    // undefined means this user has no task with this id.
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

// DELETE /api/tasks/:id - delete an owned task and return the removed task.
async function deleteTask(req: Request, res: Response): Promise<void> {
    const userId = getAuthenticatedUserId(req, res);

    if (userId === undefined) {
        return;
    }

    const id = parseTaskId(req.params.id);

    if (id === null) {
        res.status(400).json({
            success: false,
            message: "Invalid task ID"
        });
        return;
    }

    const deletedTask = await taskRepository.deleteById(userId, id);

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

// Export one object so routes can reference controller methods by name.
export const taskController = {
    getAllTasks,
    getTaskById,
    createTask,
    updateTask,
    deleteTask
};
