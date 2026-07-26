import mongoose, { Document, Schema } from "mongoose";

export interface IUser extends Document {
    name: string;
    email: string;
    password: string;
    role: string;
    posts: mongoose.Types.ObjectId[];
    profileImage?: string;
    resetPasswordToken?: string;
    resetPasswordExpires?: Date;
    resetPasswordRequestId?: string;
    failedLoginAttempts: number;
    loginBlockedUntil?: Date;
}

const userSchema = new Schema<IUser>({
    name: { type: String, required: true },
    email: { type: String, required: true },
    password: { type: String, required: true },
    role: { type: String, default: "user", enum: ["user", "admin"] },
    posts: [
        {
            type: Schema.Types.ObjectId,
            ref: "posts"
        }
    ],
    profileImage: { type: String },
    resetPasswordToken: { type: String },
    resetPasswordExpires: { type: Date },
    resetPasswordRequestId: { type: String },
    failedLoginAttempts: { type: Number, default: 0 },
    loginBlockedUntil: { type: Date }
}, {
    timestamps: true
});

export default mongoose.model<IUser>("users", userSchema);
