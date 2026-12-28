// Task router, mounted at /api/tasks by src/app.ts.
// Each route maps an HTTP method + path to a controller function.
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.ts";
import { taskController } from "./controller.ts";

const router = Router();

// Every task route requires a valid Bearer token; req.userId scopes the data.
router.use(requireAuth);

// GET /api/tasks - list the current user's tasks page by page.
router.get("/", taskController.getAllTasks);

// GET /api/tasks/:id - get one owned task by id.
router.get("/:id", taskController.getTaskById);

// POST /api/tasks - create a new task owned by the current user.
router.post("/", taskController.createTask);

// PATCH /api/tasks/:id - update fields on an owned task.
router.patch("/:id", taskController.updateTask);

// DELETE /api/tasks/:id - remove an owned task.
router.delete("/:id", taskController.deleteTask);

export default router;
