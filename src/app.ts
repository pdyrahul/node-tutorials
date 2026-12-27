import express, { Request, Response } from "express";
import taskRoutes from "./modules/tasks/routes.ts";
const app = express();

app.use(express.json());

app.get("/", (req: Request, res: Response) => {
    res.status(200).json({
        success: true,
        message: "Task Management API is running"
    });
});
// Register task routes
app.use("/api/tasks", taskRoutes);

export default app;