import request from "supertest";
import app from "../app";

describe("security regression tests", () => {
    it("rejects cookie-authenticated mutations without a CSRF token", async () => {
        const response = await request(app)
            .post("/api/post/like-unlike/6a6480cac12830fd15292b15")
            .set("Cookie", "auth_token=example");

        expect(response.status).toBe(403);
        expect(response.body.message).toMatch(/CSRF/i);
    });

    it("accepts a matching CSRF cookie and header before authentication", async () => {
        const token = "a".repeat(64);
        const response = await request(app)
            .post("/api/post/like-unlike/6a6480cac12830fd15292b15")
            .set("Cookie", [`auth_token=example`, `csrf_token=${token}`])
            .set("X-CSRF-Token", token);

        expect(response.status).toBe(401);
    });

    it("blocks traversal outside the public export directory", async () => {
        const response = await request(app)
            .get("/api/post/download")
            .query({ file: "../../private/config.json" });

        expect(response.status).toBe(400);
        expect(response.body.message).toMatch(/Invalid post export path/i);
    });

    it("rejects active markup in post previews", async () => {
        const payload = "<img src=x onerror=alert('Blogify XSS')>";
        const response = await request(app)
            .get("/api/post/preview")
            .query({ content: payload });

        expect(response.status).toBe(400);
        expect(response.text).not.toContain(payload);
        expect(response.body.message).toMatch(/HTML markup is not allowed/i);
    });
});
