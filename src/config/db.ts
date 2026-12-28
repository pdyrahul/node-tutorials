import mongoose from "mongoose";

// Central MongoDB connection helper. Only MONGODB_URI is read from the environment.
export async function connectDB(): Promise<void> {
    // Read the URI inside the function so tests can set process.env before connecting.
    const uri = process.env.MONGODB_URI?.trim();

    if (!uri) {
        throw new Error("MONGODB_URI is not set");
    }

    // Mongoose keeps a global connection pool used by all models.
    await mongoose.connect(uri);
}

// readyState 0 means already disconnected, so avoid closing twice on shutdown/tests.
export async function disconnectDB(): Promise<void> {
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }
}
