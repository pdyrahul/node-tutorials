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

// GET /api/tasks - return one page of tasks with pagination metadata.
async function getAllTasks(
    req: Request,
    res: Response
): Promise<void> {
    const pagination = parsePaginationQuery(req.query);

    if (!pagination) {
        res.status(400).json({
            success: false,
            message: "Invalid pagination parameters"
        });
        return;
    }

    const { tasks, total } = await taskRepository.findPage(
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

// GET /api/tasks/:id - validate the id, then return the matching task.
async function getTaskById(
    req: Request,
    res: Response
): Promise<void> {
    // parseTaskId returns null for non-positive or non-integer values.
    const id = parseTaskId(req.params.id);

    if (id === null) {
        res.status(400).json({
            success: false,
            message: "Invalid task ID"
        });
        return;
    }

    const task = await taskRepository.findById(id);

    // A missing task is a 404, not a server error.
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

// POST /api/tasks - validate the body, create a task, and return 201.
async function createTask(
    req: Request,
    res: Response
): Promise<void> {
    // Shared validation trims strings and rejects missing or unknown fields.
    const input = parseCreateTaskInput(req.body);

    if (!input) {
        res.status(400).json({
            success: false,
            message: "Invalid task data"
        });
        return;
    }

    const newTask = await taskRepository.create(input);

    // 201 means a new resource was created.
    res.status(201).json({
        success: true,
        message: "Task created successfully",
        data: newTask
    });
}

// PATCH /api/tasks/:id - update only the fields sent in the body.
async function updateTask(
    req: Request,
    res: Response
): Promise<void> {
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

    const updatedTask = await taskRepository.update(id, input);

    // undefined means no task with this id exists.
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

// DELETE /api/tasks/:id - delete a task and return the removed task.
async function deleteTask(
    req: Request,
    res: Response
): Promise<void> {
    const id = parseTaskId(req.params.id);

    if (id === null) {
        res.status(400).json({
            success: false,
            message: "Invalid task ID"
        });
        return;
    }

    const deletedTask = await taskRepository.deleteById(id);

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
