import type { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { logger } from "../utils/logger.js";
import activityModel from "../models/activity.js";

const safePath = (request: Request) => request.path || "/";

const validRequestId = (value?: string) =>
    value && /^[A-Za-z0-9._:-]{1,128}$/.test(value) ? value : undefined;

const actionFor = (method: string) => {
    switch (method.toUpperCase()) {
        case "POST": return "create";
        case "PUT":
        case "PATCH": return "update";
        case "DELETE": return "delete";
        default: return "read";
    }
};

const outcomeFor = (status: number) => {
    if (status >= 500) return "error";
    if (status >= 400) return "denied";
    return "success";
};

export const activityLogger = (req: Request, res: Response, next: NextFunction) => {
    const requestId = validRequestId(req.header("x-request-id")) || randomUUID();
    const startedAt = process.hrtime.bigint();
    let logged = false;

    res.setHeader("x-request-id", requestId);

    const logActivity = (aborted = false) => {
        if (logged) return;
        logged = true;

        const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
        const details = {
            requestId,
            method: req.method,
            action: actionFor(req.method),
            path: safePath(req),
            status: res.statusCode,
            outcome: aborted ? "aborted" : outcomeFor(res.statusCode),
            durationMs: Number(durationMs.toFixed(2)),
            actorId: req.user?.userId,
            actorName: req.user?.name,
            actorRole: req.user?.role,
            ip: req.ip,
            userAgent: req.get("user-agent")?.slice(0, 256),
            responseBytes: Number(res.getHeader("content-length")) || undefined
        };

        if (aborted || res.statusCode >= 500) logger.error("user_activity", details);
        else if (res.statusCode >= 400) logger.warn("user_activity", details);
        else logger.info("user_activity", details);

        activityModel.create(details).catch((error: unknown) => {
            logger.error("activity_persistence_failed", {
                requestId,
                message: error instanceof Error ? error.message : "Unknown error"
            });
        });
    };

    res.once("finish", () => logActivity());
    res.once("close", () => logActivity(!res.writableFinished));

    next();
};
