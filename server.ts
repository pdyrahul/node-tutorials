// Application entry point.
// 1. Connect to MongoDB before opening the HTTP port.
// 2. Close the HTTP server and MongoDB cleanly on shutdown signals.
import app from "./src/app.js";
import { connectDB, disconnectDB } from "./src/config/db.js";

const PORT = 8080;

async function start(): Promise<void> {
    // Fail at startup if MongoDB is unavailable instead of accepting broken requests.
    await connectDB();

    // Start accepting HTTP requests only after the database connection is ready.
    const server = app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });

    // Graceful shutdown: stop accepting new requests, then close the DB connection.
    const shutdown = (signal: NodeJS.Signals) => {
        console.log(`${signal} received, shutting down`);
        server.close(async (error) => {
            if (error) {
                console.error("Failed to close server", error);
                process.exit(1);
            }

            await disconnectDB();
            process.exit(0);
        });
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
}

// start() is async, so catch startup failures and exit with an error code.
start().catch((error: unknown) => {
    console.error("Failed to start server", error);
    process.exit(1);
});
