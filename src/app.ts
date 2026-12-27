import express, { Request, Response, NextFunction } from "express";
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

app.use((_req: Request, res: Response) => {
    res.status(404).json({
        success: false,
        message: "Route not found"
    });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && "body" in err) {
        res.status(400).json({
            success: false,
            message: "Invalid JSON body"
        });
        return;
    }

    console.error(err);

    res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});

export default app;
