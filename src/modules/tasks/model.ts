import { Schema, model } from "mongoose";
import type { Task } from "./types.ts";

// Mongoose schema defines document fields, validation, trimming, defaults and indexes.
// versionKey: false stops Mongoose from adding an internal __v field to documents.
const taskSchema = new Schema<Task>(
    {
        // Numeric id keeps the existing API contract; unique + index prevents duplicates.
        id: { type: Number, required: true, unique: true, index: true },
        title: { type: String, required: true, trim: true },
        description: { type: String, required: true, trim: true },
        completed: { type: Boolean, required: true, default: false }
    },
    { versionKey: false }
);

// Mongoose pluralizes "Task" to the collection name "tasks".
export const TaskModel = model<Task>("Task", taskSchema);

// Separate collection that stores the running sequence used to generate task IDs.
export interface TaskCounter {
    _id: string;
    seq: number;
}

const counterSchema = new Schema<TaskCounter>(
    {
        // Example counter document: { _id: "tasks", seq: 2 }.
        _id: { type: String, required: true },
        seq: { type: Number, required: true, default: 0 }
    },
    { versionKey: false }
);

export const CounterModel = model<TaskCounter>("Counter", counterSchema);
