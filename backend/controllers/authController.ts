import { Request, Response } from "express";
import userModel from "../models/user.js";
import * as bcrypt from "bcrypt";
import { generateToken } from "../utils/jwt.js";
import {
    signupSchema,
    loginSchema,
    updatePasswordSchema,
    forgotPasswordSchema,
    resetPasswordSchema
} from "../validators/validation.js";
import crypto from "crypto";
import nodemailer from "nodemailer";
import { logger } from "../utils/logger.js";

const INVALID_LOGIN_MESSAGE = "Invalid email or password";
const DUMMY_PASSWORD_HASH = "$2b$10$ybty49x9cC8r/.7SZ50HUuzGVLsEQ9d9RyS519ksDwQUfn/cU9VYe";

export class AuthController {
    private mailTransporter: nodemailer.Transporter | null = null;
    private readonly maxLoginAttempts = 5;
    private readonly loginBlockMs = 15 * 60 * 1000;

    private sendPasswordResetEmail = async (email: string, otp: string): Promise<void> => {
        const host = process.env.SMTP_HOST;
        const service = process.env.EMAIL_SERVICE;
        const port = Number(process.env.SMTP_PORT || 587);
        const user = process.env.SMTP_USER || process.env.EMAIL_USER;
        const pass = process.env.SMTP_PASS || process.env.EMAIL_PASSWORD;
        const from = process.env.SMTP_FROM || user || "no-reply@blogify.local";

        if (process.env.NODE_ENV === "test") {
            return;
        }

        if ((!host && !service) || !user || !pass) {
            if (process.env.NODE_ENV !== "production") {
                logger.warn("password_reset_email_skipped", {
                    reason: "email_service_not_configured"
                });
                return;
            }
            throw new Error("Email service is not configured");
        }

        if (!this.mailTransporter) {
            this.mailTransporter = nodemailer.createTransport(
                service?.toLowerCase() === "gmail"
                    ? {
                        host: "smtp.gmail.com",
                        port: 587,
                        secure: false,
                        auth: { user, pass },
                        pool: true,
                        maxConnections: 2,
                        connectionTimeout: 7000,
                        greetingTimeout: 7000,
                        socketTimeout: 10000
                    }
                    : service
                    ? {
                        service,
                        auth: { user, pass },
                        pool: true,
                        maxConnections: 2,
                        connectionTimeout: 5000,
                        greetingTimeout: 5000,
                        socketTimeout: 10000
                    }
                    : {
                        host,
                        port,
                        secure: port === 465,
                        auth: { user, pass },
                        pool: true,
                        maxConnections: 2,
                        connectionTimeout: 5000,
                        greetingTimeout: 5000,
                        socketTimeout: 10000
                    }
            );
        }

        await this.mailTransporter.sendMail({
            from,
            to: email,
            subject: "Your Blogify password reset code",
            text: `Your password reset code is ${otp}. It expires in 10 minutes. If you did not request it, ignore this email.`,
            html: `<p>Your Blogify password reset code is:</p><p style=\"font-size:28px;font-weight:bold;letter-spacing:6px\">${otp}</p><p>It expires in 10 minutes. If you did not request it, ignore this email.</p>`
        });
    };

    // Register Account
    signupUser = async (req: Request, res: Response): Promise<void> => {
        try {
            const mappedBody = {
                ...req.body,
                name: req.body?.name || `${req.body?.firstname || ""} ${req.body?.lastname || ""}`.trim()
            };

            // Validate request body
            const validatedData = signupSchema.parse(mappedBody);
            
            // Check if a user with the provided email already exists in the database
            const user = await userModel.findOne({ email: validatedData.email });
            if (user) {
                res.status(409).send({ message: "Email already exists!", success: false });
            } else {
                bcrypt.genSalt(10, (err, salt) => {
                    bcrypt.hash(validatedData.password, salt, async (err, hash) => {
                        const createdUser = await userModel.create({
                            name: validatedData.name,
                            email: validatedData.email,
                            password: hash,
                            role: validatedData.role || "user"
                        });
                        res.status(201).send({ message: "User Created", success: true });
                    });
                });
            }
        } catch (err) {
            res.status(400).send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };

    // Login Account
    loginUser = async (req: Request, res: Response): Promise<void> => {
        try {

            const validatedData = loginSchema.parse(req.body);
            
            const user = await userModel.findOne({ email: validatedData.email });
            if (!user) {
                await bcrypt.compare(validatedData.password, DUMMY_PASSWORD_HASH);
                res.status(401).send({ message: INVALID_LOGIN_MESSAGE, success: false });
                return;
            }

            const now = Date.now();
            const blockedUntil = user.loginBlockedUntil?.getTime() || 0;
            if (blockedUntil > now) {
                const retryAfter = Math.max(1, Math.ceil((blockedUntil - now) / 1000));
                res.setHeader("Retry-After", retryAfter.toString());
                logger.warn("login_account_blocked", {
                    userId: (user._id as any).toString(),
                    retryAfter
                });
                res.status(429).send({
                    message: "Account temporarily locked due to too many failed login attempts. Try again later.",
                    success: false,
                    retryAfter
                });
                return;
            }

            if (user.loginBlockedUntil && blockedUntil <= now) {
                user.failedLoginAttempts = 0;
                user.loginBlockedUntil = undefined;
                await user.save();
            }

            // Use promise-based bcrypt comparison
            const isPasswordValid = await bcrypt.compare(validatedData.password, user.password);
            
            if (isPasswordValid) {
                if (user.failedLoginAttempts || user.loginBlockedUntil) {
                    user.failedLoginAttempts = 0;
                    user.loginBlockedUntil = undefined;
                    await user.save();
                }
                const payload = {
                    email: user.email,
                    name: user.name,
                    role: user.role,
                    userId: (user._id as any).toString()
                };
                const token = generateToken(payload);
                
                // Set JWT token in httpOnly cookie
                res.cookie("auth_token", token, {
                    httpOnly: true,
                    secure: process.env.NODE_ENV === "production",
                    sameSite: "lax",
                    maxAge: 3000 * 1000 // Same as token expiry (in milliseconds)
                });
                
                res.send({
                    message: "Logged in successfully",
                    success: true,
                    token: token,
                    data: {
                        _id: (user._id as any).toString(),
                        name: user.name,
                        email: user.email,
                        role: user.role,
                        profileImage: user.profileImage || ""
                    }
                });
            } else {
                user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
                if (user.failedLoginAttempts >= this.maxLoginAttempts) {
                    user.loginBlockedUntil = new Date(now + this.loginBlockMs);
                    await user.save();
                    const retryAfter = Math.ceil(this.loginBlockMs / 1000);
                    res.setHeader("Retry-After", retryAfter.toString());
                    logger.warn("login_account_locked", {
                        userId: (user._id as any).toString(),
                        failedAttempts: user.failedLoginAttempts,
                        retryAfter
                    });
                    res.status(429).send({
                        message: "Account temporarily locked for 15 minutes due to too many failed login attempts.",
                        success: false,
                        retryAfter
                    });
                    return;
                }

                await user.save();
                res.status(401).send({ message: INVALID_LOGIN_MESSAGE, success: false });
            }
        } catch (err) {
            res.status(400).send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };

    forgotPassword = async (req: Request, res: Response): Promise<void> => {
        try {
            const validatedData = forgotPasswordSchema.parse(req.body);
            const email = validatedData.email.trim();
            const user = await userModel
                .findOne({ email })
                .collation({ locale: "en", strength: 2 });

            if (!user) {
                res.status(404).send({
                    message: "No account is registered with this email address.",
                    success: false
                });
                return;
            }

            const otp = crypto.randomInt(1000, 10000).toString();
            const hashedToken = crypto.createHash("sha256").update(otp).digest("hex");
            const requestId = crypto.randomUUID();

            user.resetPasswordRequestId = requestId;
            await user.save();

            // Only make an OTP valid after Gmail has accepted that exact code.
            // This prevents a failed or overlapping request from invalidating a
            // code that the user has already received.
            await this.sendPasswordResetEmail(user.email, otp);

            const updatedUser = await userModel.findOneAndUpdate(
                { _id: user._id, resetPasswordRequestId: requestId },
                {
                    $set: {
                        resetPasswordToken: hashedToken,
                        resetPasswordExpires: new Date(Date.now() + 10 * 60 * 1000)
                    },
                    $unset: { resetPasswordRequestId: "" }
                },
                { new: true }
            );

            if (!updatedUser) {
                res.status(409).send({
                    message: "A newer reset code was requested. Please use the newest email.",
                    success: false
                });
                return;
            }

            const responsePayload: {
                message: string;
                success: boolean;
                data?: {
                    resetToken: string;
                };
            } = {
                message: "A four-digit password reset code has been sent to your email.",
                success: true
            };

            if (process.env.NODE_ENV === "test") {
                responsePayload.data = {
                    resetToken: otp
                };
            }

            res.send(responsePayload);
        } catch (err) {
            res.status(400).send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };

    resetPassword = async (req: Request, res: Response): Promise<void> => {
        try {
            const validatedData = resetPasswordSchema.parse(req.body);
            const email = validatedData.email.trim();

            if (validatedData.new_password !== validatedData.confirm_new_password) {
                res.send({
                    message: "New passwords do not match.",
                    success: false
                });
                return;
            }

            const hashedToken = crypto.createHash("sha256").update(validatedData.token).digest("hex");

            const user = await userModel.findOne({
                email,
                resetPasswordToken: hashedToken,
                resetPasswordExpires: { $gt: new Date() }
            }).collation({ locale: "en", strength: 2 });

            if (!user) {
                res.status(400).send({
                    message: "Invalid or expired reset token",
                    success: false
                });
                return;
            }

            const salt = await bcrypt.genSalt(10);
            const hash = await bcrypt.hash(validatedData.new_password, salt);

            user.password = hash;
            user.resetPasswordToken = undefined;
            user.resetPasswordExpires = undefined;
            user.resetPasswordRequestId = undefined;
            await user.save();

            res.send({
                message: "Password reset successfully",
                success: true
            });
        } catch (err) {
            res.status(400).send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };

    // Update password
    updatePassword = async (req: Request, res: Response): Promise<void> => {
        try {
            const validatedData = updatePasswordSchema.parse(req.body);
            const user = await userModel.findOne({ _id: req.user!.userId });

            if (!user) {
                res.status(404).send({ message: "User not found", success: false });
                return;
            }

            const currentPasswordMatches = await bcrypt.compare(validatedData.current_password, user.password);
            if (!currentPasswordMatches) {
                res.status(401).send({ message: "Current password is incorrect", success: false });
                return;
            }
            if (validatedData.new_password !== validatedData.confirm_new_password) {
                res.status(400).send({ message: "New passwords do not match.", success: false });
                return;
            }
            if (await bcrypt.compare(validatedData.new_password, user.password)) {
                res.status(400).send({ message: "New password must be different from the current password", success: false });
                return;
            }

            user.password = await bcrypt.hash(validatedData.new_password, 10);
            await user.save();
            res.send({ message: "Password updated successfully", success: true });
        } catch (err) {
            res.status(400).send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };
}
