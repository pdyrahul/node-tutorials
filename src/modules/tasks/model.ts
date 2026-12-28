import { Schema, model } from "mongoose";
import type { TaskRecord } from "./types.ts";

// Mongoose schema defines document fields, validation, trimming, defaults and indexes.
// versionKey: false stops Mongoose from adding an internal __v field to documents.
const taskSchema = new Schema<TaskRecord>(
    {
        // Numeric id keeps the existing API contract; unique + index prevents duplicates.
        id: { type: Number, required: true, unique: true, index: true },
        // Owner comes from the verified JWT and scopes every task query.
        userId: { type: Number, required: true, index: true },
        title: { type: String, required: true, trim: true },
        description: { type: String, required: true, trim: true },
        completed: { type: Boolean, required: true, default: false }
    },
    { versionKey: false }
);

// Mongoose pluralizes "Task" to the collection name "tasks".
export const TaskModel = model<TaskRecord>("Task", taskSchema);
