import request from "supertest";
import app from "../../app";
import { UserModel } from "../../models/user.model";
import { resetLoginBruteForce } from "../../../middlewares/loginBruteForce";
import { cleanupUserByEmail, registerUser, uniqueSuffix } from "../helpers";

describe("persistent account login lockout", () => {
    const email = `lockout.${uniqueSuffix()}@example.com`;
    const password = "Password123";

    beforeAll(async () => {
        resetLoginBruteForce();
        await registerUser({ name: "Lockout User", email, password });
    });

    afterAll(async () => {
        resetLoginBruteForce();
        await cleanupUserByEmail(email);
    });

    it("locks the account for 15 minutes after five wrong passwords", async () => {
        for (let attempt = 1; attempt <= 4; attempt += 1) {
            const response = await request(app).post("/api/auth/login").send({ email, password: "WrongPassword" });
            expect(response.status).toBe(401);
        }

        const fifthFailure = await request(app).post("/api/auth/login").send({ email, password: "WrongPassword" });
        expect(fifthFailure.status).toBe(429);
        expect(Number(fifthFailure.headers["retry-after"])).toBe(900);

        const correctPasswordWhileLocked = await request(app).post("/api/auth/login").send({ email, password });
        expect(correctPasswordWhileLocked.status).toBe(429);

        const user = await UserModel.findOne({ email }).lean();
        expect(user?.failedLoginAttempts).toBe(5);
        expect(user?.loginBlockedUntil?.getTime()).toBeGreaterThan(Date.now());
    });

    it("allows login after the lock expires and clears lockout state", async () => {
        await UserModel.updateOne({ email }, { $set: { loginBlockedUntil: new Date(Date.now() - 1000) } });

        const response = await request(app).post("/api/auth/login").send({ email, password });
        expect(response.status).toBe(200);

        const user = await UserModel.findOne({ email }).lean();
        expect(user?.failedLoginAttempts).toBe(0);
        expect(user?.loginBlockedUntil).toBeUndefined();
    });
});
