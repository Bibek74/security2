import mongoose, { Document, Schema } from "mongoose";

export interface IActivity extends Document {
    requestId: string;
    method: string;
    action: "read" | "create" | "update" | "delete";
    path: string;
    status: number;
    outcome: "success" | "denied" | "error" | "aborted";
    durationMs: number;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
    ip?: string;
    userAgent?: string;
    responseBytes?: number;
    createdAt: Date;
}

const activitySchema = new Schema<IActivity>({
    requestId: { type: String, required: true, index: true },
    method: { type: String, required: true },
    action: { type: String, enum: ["read", "create", "update", "delete"], required: true },
    path: { type: String, required: true },
    status: { type: Number, required: true },
    outcome: { type: String, enum: ["success", "denied", "error", "aborted"], required: true },
    durationMs: { type: Number, required: true },
    actorId: { type: String, index: true },
    actorName: String,
    actorRole: String,
    ip: String,
    userAgent: String,
    responseBytes: Number,
    createdAt: { type: Date, default: Date.now, expires: "90d", index: true }
}, { versionKey: false });

export default mongoose.model<IActivity>("activities", activitySchema);
