import { createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { logger } from "../utils/logger.js";

type Attempt = { count: number; resetAt: number };

const attempts = new Map<string, Attempt>();
const WINDOW_MS = 15 * 60 * 1000;
const ACCOUNT_LIMIT = 5;
const IP_LIMIT = 25;
const MAX_TRACKED_KEYS = 10_000;

const emailFingerprint = (value: unknown) => {
    const email = typeof value === "string" ? value.trim().toLowerCase() : "missing";
    return createHash("sha256").update(email).digest("hex").slice(0, 16);
};

const currentAttempt = (key: string, now: number) => {
    const entry = attempts.get(key);
    if (!entry || entry.resetAt <= now) {
        if (entry) attempts.delete(key);
        return undefined;
    }
    return entry;
};

const recordFailure = (key: string, now: number) => {
    const entry = currentAttempt(key, now);
    attempts.set(key, entry
        ? { ...entry, count: entry.count + 1 }
        : { count: 1, resetAt: now + WINDOW_MS });

    // Bound memory even when an attacker continually supplies new identities.
    if (attempts.size > MAX_TRACKED_KEYS) {
        attempts.delete(attempts.keys().next().value as string);
    }
};

export const loginBruteForce = (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const account = emailFingerprint(req.body?.email);
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const accountKey = `account:${ip}:${account}`;
    const ipKey = `ip:${ip}`;
    const accountAttempt = currentAttempt(accountKey, now);
    const ipAttempt = currentAttempt(ipKey, now);
    const blocked = (accountAttempt?.count ?? 0) >= ACCOUNT_LIMIT ? accountAttempt
        : (ipAttempt?.count ?? 0) >= IP_LIMIT ? ipAttempt
        : undefined;

    if (blocked) {
        const retryAfter = Math.max(1, Math.ceil((blocked.resetAt - now) / 1000));
        res.setHeader("Retry-After", retryAfter.toString());
        logger.warn("login_rate_limited", { ip, accountFingerprint: account, retryAfter });
        res.status(429).send({
            message: "Too many login attempts. Please try again later.",
            success: false,
            retryAfter
        });
        return;
    }

    res.once("finish", () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
            attempts.delete(accountKey);
            return;
        }

        // Only actual credential failures count; malformed requests do not.
        if (res.statusCode === 401 || res.statusCode === 404) {
            const failureTime = Date.now();
            recordFailure(accountKey, failureTime);
            recordFailure(ipKey, failureTime);
        }
    });

    next();
};

// Allows isolated tests and graceful state cleanup without exposing the store itself.
export const resetLoginBruteForce = () => attempts.clear();
