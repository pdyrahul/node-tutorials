import { Router } from "express";
import { taskController } from "./controller.ts";

const router = Router();

// GET all tasks
router.get("/", taskController.getAllTasks);
// GET task by ID
router.get("/:id", taskController.getTaskById);
// POST create a new task
router.post("/", taskController.createTask);
// PATCH update an existing task
router.patch("/:id", taskController.updateTask);
// DELETE a task by ID
router.delete("/:id", taskController.deleteTask);
export default router;