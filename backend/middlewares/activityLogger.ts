import type { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { logger } from "../utils/logger.js";

const safePath = (request: Request) => request.path || "/";

export const activityLogger = (req: Request, res: Response, next: NextFunction) => {
    const requestId = req.header("x-request-id") || randomUUID();
    const startedAt = process.hrtime.bigint();

    res.setHeader("x-request-id", requestId);

    res.on("finish", () => {
        const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
        const details = {
            requestId,
            method: req.method,
            path: safePath(req),
            status: res.statusCode,
            durationMs: Number(durationMs.toFixed(2))
        };

        if (res.statusCode >= 500) logger.error("http_request", details);
        else if (res.statusCode >= 400) logger.warn("http_request", details);
        else logger.info("http_request", details);
    });

    next();
};
