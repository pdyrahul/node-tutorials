import type { Request, Response } from "express";
import { taskRepository } from "./repository.ts";
import {
    parseCreateTaskInput,
    parseTaskId,
    parseUpdateTaskInput
} from "./validation.ts";

async function getAllTasks(
    _req: Request,
    res: Response
): Promise<void> {
    const tasks = await taskRepository.findAll();

    res.status(200).json({
        success: true,
        data: tasks
    });
}

async function getTaskById(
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

    const task = await taskRepository.findById(id);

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
    req: Request,
    res: Response
): Promise<void> {
    const input = parseCreateTaskInput(req.body);

    if (!input) {
        res.status(400).json({
            success: false,
            message: "Invalid task data"
        });
        return;
    }

    const newTask = await taskRepository.create(input);

    res.status(201).json({
        success: true,
        message: "Task created successfully",
        data: newTask
    });
}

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

    const input = parseUpdateTaskInput(req.body);

    if (!input) {
        res.status(400).json({
            success: false,
            message: "Invalid update data"
        });
        return;
    }

    const updatedTask = await taskRepository.update(id, input);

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

export const taskController = {
    getAllTasks,
    getTaskById,
    createTask,
    updateTask,
    deleteTask
};
