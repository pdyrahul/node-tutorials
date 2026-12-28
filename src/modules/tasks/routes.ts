// Task router, mounted at /api/tasks by src/app.ts.
// Each route maps an HTTP method + path to a controller function.
import { Router } from "express";
import { taskController } from "./controller.ts";

const router = Router();

// GET /api/tasks - list tasks page by page.
router.get("/", taskController.getAllTasks);

// GET /api/tasks/:id - get one task by id.
router.get("/:id", taskController.getTaskById);

// POST /api/tasks - create a new task.
router.post("/", taskController.createTask);

// PATCH /api/tasks/:id - update fields on an existing task.
router.patch("/:id", taskController.updateTask);

// DELETE /api/tasks/:id - remove a task.
router.delete("/:id", taskController.deleteTask);

export default router;
