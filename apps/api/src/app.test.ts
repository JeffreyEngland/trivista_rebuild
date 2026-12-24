import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";
import { pool } from "./db.js";
import { migrate } from "./migrate.js";
import { seed } from "./seed.js";

const app = createApp();

describe("Phase 1 API", () => {
  beforeAll(async () => {
    process.env.FILEMAKER_MOCK = "true";
    process.env.EMBED_MOCK = "true";
    await migrate();
    await seed();
  });

  afterAll(async () => {
    await pool.end();
  });

  it("reports health", async () => {
    const response = await request(app).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.phase).toBe(1);
  });

  it("logs in with a hashed seed PIN", async () => {
    const response = await request(app).post("/api/auth/login").send({ pin: "1234" });
    expect(response.status).toBe(200);
    expect(response.body.token).toBeTruthy();
    expect(response.body.employee.name).toBe("Alex Rivera");
    expect(JSON.stringify(response.body)).not.toContain("login_code_hash");
  });

  it("looks up card details and history without charging", async () => {
    const details = await request(app).get("/api/cards/00123456");
    expect(details.status).toBe(200);
    expect(details.body.cardMarking).toBe("00123456");

    const history = await request(app).get("/api/cards/00123456/history?pageRecords=10");
    expect(history.status).toBe(200);
    expect(history.body.cardMarking).toBe("00123456");
    expect(Array.isArray(history.body.history)).toBe(true);
  });

  it("does not expose charge, refund, or merge routes", async () => {
    const login = await request(app).post("/api/auth/login").send({ pin: "2468" });
    const token = login.body.token as string;
    const forbidden = [
      "/api/admissions/charge",
      "/api/refunds/swipe",
      "/api/refunds/arcade",
      "/api/cards/merge",
    ];
    for (const path of forbidden) {
      const response = await request(app).post(path).set("Authorization", `Bearer ${token}`).send({});
      expect(response.status).toBe(404);
    }
  });

  it("serves home merge history and previous sessions without login", async () => {
    const merges = await request(app).get("/api/history/merges");
    expect(merges.status).toBe(200);
    expect(Array.isArray(merges.body.merges)).toBe(true);
    expect(merges.body.merges[0]?.source_card).toBeTruthy();

    const sessions = await request(app).get("/api/history/previous-sessions");
    expect(sessions.status).toBe(200);
    expect(Array.isArray(sessions.body.sessions)).toBe(true);
  });

  it("blocks a Level_4 attendant from admin sync", async () => {
    const login = await request(app).post("/api/auth/login").send({ pin: "1234" });
    const token = login.body.token as string;
    const response = await request(app).post("/api/sync/employees").set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(403);
  });

  it("lets a manager run mocked FileMaker sync", async () => {
    const login = await request(app).post("/api/auth/login").send({ pin: "2468" });
    const token = login.body.token as string;
    const response = await request(app).post("/api/sync/employees").set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
  });
});
