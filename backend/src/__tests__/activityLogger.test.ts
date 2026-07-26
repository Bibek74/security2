import express from "express";
import request from "supertest";
import { activityLogger } from "../../middlewares/activityLogger";
import { logger } from "../../utils/logger";

jest.mock("../../utils/logger", () => ({
    logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() }
}));
jest.mock("../../models/activity", () => ({
    __esModule: true,
    default: { create: jest.fn().mockResolvedValue({}) }
}));

describe("activityLogger", () => {
    const app = express();
    app.use(activityLogger);
    app.get("/public", (_req, res) => res.json({ ok: true }));
    app.post("/private", (req, res) => {
        req.user = { userId: "user-123", email: "u@example.com", name: "User", role: "user" };
        res.status(201).json({ ok: true });
    });
    app.get("/denied", (_req, res) => res.status(403).json({ ok: false }));

    beforeEach(() => jest.clearAllMocks());

    it("correlates a request and logs a successful authenticated activity", async () => {
        const response = await request(app)
            .post("/private?token=must-not-be-logged")
            .set("x-request-id", "request-123")
            .set("user-agent", "activity-test");

        expect(response.headers["x-request-id"]).toBe("request-123");
        expect(logger.info).toHaveBeenCalledWith("user_activity", expect.objectContaining({
            requestId: "request-123",
            action: "create",
            path: "/private",
            status: 201,
            outcome: "success",
            actorId: "user-123",
            actorRole: "user",
            userAgent: "activity-test"
        }));
        expect(JSON.stringify((logger.info as jest.Mock).mock.calls)).not.toContain("must-not-be-logged");
    });

    it("warns for denied activity and replaces an unsafe request id", async () => {
        const response = await request(app).get("/denied").set("x-request-id", "invalid id");

        expect(response.headers["x-request-id"]).not.toBe("invalid id");
        expect(logger.warn).toHaveBeenCalledWith("user_activity", expect.objectContaining({
            action: "read",
            status: 403,
            outcome: "denied"
        }));
    });
});
