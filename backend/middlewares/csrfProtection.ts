import { randomBytes, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

const CSRF_COOKIE = "csrf_token";
const CSRF_HEADER = "x-csrf-token";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const configuredOrigins = () => new Set(
    (process.env.CORS_ORIGINS || "http://localhost:3000,http://localhost:3001,http://10.0.2.2:3000")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
);

const tokensMatch = (left: string, right: string) => {
    const leftBuffer = Buffer.from(left);
    const rightBuffer = Buffer.from(right);
    return leftBuffer.length === rightBuffer.length
        && timingSafeEqual(leftBuffer, rightBuffer);
};

export const issueCsrfToken = (_req: Request, res: Response): void => {
    const csrfToken = randomBytes(32).toString("hex");
    res.cookie(CSRF_COOKIE, csrfToken, {
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 1000
    });
    res.setHeader("Cache-Control", "no-store");
    res.send({ success: true, csrfToken });
};

export const csrfProtection = (req: Request, res: Response, next: NextFunction): void => {
    if (SAFE_METHODS.has(req.method.toUpperCase())) {
        next();
        return;
    }

    const origin = req.get("origin");
    if (origin && !configuredOrigins().has(origin)) {
        res.status(403).send({ success: false, message: "Invalid request origin" });
        return;
    }

    if (req.cookies?.auth_token) {
        const cookieToken = req.cookies?.[CSRF_COOKIE];
        const headerToken = req.get(CSRF_HEADER);
        if (!cookieToken || !headerToken || !tokensMatch(cookieToken, headerToken)) {
            res.status(403).send({ success: false, message: "Invalid or missing CSRF token" });
            return;
        }
    }

    next();
};
