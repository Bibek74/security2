import express from "express";
import request from "supertest";
import { loginBruteForce, resetLoginBruteForce } from "../../middlewares/loginBruteForce";
import { logger } from "../../utils/logger";

jest.mock("../../utils/logger", () => ({
    logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() }
}));

describe("loginBruteForce", () => {
    const app = express();
    app.use(express.json());
    app.post("/login", loginBruteForce, (req, res) => {
        if (req.body.password === "correct") res.json({ success: true });
        else res.status(401).json({ success: false });
    });

    beforeEach(() => {
        resetLoginBruteForce();
        jest.clearAllMocks();
    });

    it("blocks an account and IP pair after five failed logins", async () => {
        for (let attempt = 0; attempt < 5; attempt += 1) {
            const response = await request(app).post("/login").send({
                email: "User@Example.com",
                password: "wrong"
            });
            expect(response.status).toBe(401);
        }

        const blocked = await request(app).post("/login").send({
            email: "user@example.com",
            password: "correct"
        });

        expect(blocked.status).toBe(429);
        expect(blocked.headers["retry-after"]).toBeDefined();
        expect(blocked.body).toEqual(expect.objectContaining({ success: false, retryAfter: expect.any(Number) }));
        expect(logger.warn).toHaveBeenCalledWith("login_rate_limited", expect.objectContaining({
            accountFingerprint: expect.not.stringContaining("user@example.com")
        }));
    });

    it("clears account failures after a successful login", async () => {
        await request(app).post("/login").send({ email: "user@example.com", password: "wrong" });
        expect((await request(app).post("/login").send({ email: "user@example.com", password: "correct" })).status).toBe(200);

        for (let attempt = 0; attempt < 5; attempt += 1) {
            expect((await request(app).post("/login").send({
                email: "user@example.com",
                password: "wrong"
            })).status).toBe(401);
        }
    });
});
