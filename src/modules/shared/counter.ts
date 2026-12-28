import { Schema, model } from "mongoose";

// Shared counters collection: one document per numeric sequence, e.g. "tasks" or "users".
export interface Counter {
    _id: string;
    seq: number;
}

const counterSchema = new Schema<Counter>(
    {
        _id: { type: String, required: true },
        seq: { type: Number, required: true, default: 0 }
    },
    { versionKey: false }
);

// Every module uses this model with its own _id so IDs stay unique per collection.
export const CounterModel = model<Counter>("Counter", counterSchema);

// Atomically reserve the next number for one sequence, creating it on first use.
export async function nextSequence(counterId: string): Promise<number> {
    const counter = await CounterModel.findOneAndUpdate(
        { _id: counterId },
        { $inc: { seq: 1 } },
        { returnDocument: "after", upsert: true }
    ).lean();

    if (!counter) {
        throw new Error(`Failed to generate sequence for ${counterId}`);
    }

    return counter.seq;
}
