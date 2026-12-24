import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";
import { pool, query } from "./db.js";
import { resetMockEmbedState } from "./embed/fixtures.js";
import { migrate } from "./migrate.js";
import { seed } from "./seed.js";

const app = createApp();

describe("Phase 3 API", () => {
  beforeAll(async () => {
    process.env.FILEMAKER_MOCK = "true";
    process.env.EMBED_MOCK = "true";
    await migrate();
    await seed();
  });

  beforeEach(() => {
    resetMockEmbedState();
  });

  afterAll(async () => {
    await pool.end();
  });

  it("reports health", async () => {
    const response = await request(app).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.phase).toBe(3);
    expect(response.body.embedMock).toBe(true);
  });

  it("logs in with a hashed seed PIN", async () => {
    const response = await request(app).post("/api/auth/login").send({ pin: "1234" });
    expect(response.status).toBe(200);
    expect(response.body.token).toBeTruthy();
    expect(response.body.employee.name).toBe("Alex Rivera");
    expect(JSON.stringify(response.body)).not.toContain("login_code_hash");
  });

  it("looks up card details and history without charging", async () => {
    const details = await request(app).get("/api/cards/0511180352");
    expect(details.status).toBe(200);
    expect(details.body.cardMarking).toBe("0511180352");
    expect(details.body.cash).toBe("125.00");

    const history = await request(app).get("/api/cards/0511180352/history?pageRecords=10");
    expect(history.status).toBe(200);
    expect(history.body.cardMarking).toBe("0511180352");
    expect(Array.isArray(history.body.history)).toBe(true);
  });

  it("refunds a swipe, caps ride refunds at 4, and keeps cards as mocked text", async () => {
    const devices = await request(app).get("/api/devices");
    const front = (devices.body.devices as Array<{ id: string; location: string }>).find(
      (device) => device.location === "Front Counter",
    );
    const login = await request(app).post("/api/auth/login").send({ pin: "1234", deviceId: front?.id });
    const token = login.body.token as string;

    const started = await request(app).post("/api/admissions/sessions").set("Authorization", `Bearer ${token}`).send({});
    const sessionId = started.body.session.id as string;
    const charged = await request(app)
      .post("/api/admissions/charge")
      .set("Authorization", `Bearer ${token}`)
      .send({ sessionId, cardMarking: "0511180352", quantity: 1 });
    expect(charged.status).toBe(200);
    const swipeId = charged.body.admissions[0].swipes[0].id as string;

    const refunded = await request(app)
      .post("/api/refunds/swipe")
      .set("Authorization", `Bearer ${token}`)
      .send({ swipeResultId: swipeId });
    expect(refunded.status).toBe(200);
    expect(refunded.body.mocked).toBe(true);
    expect(refunded.body.cardMarking).toBe("0511180352");
    expect(refunded.body.command).toBe("adjust");

    const again = await request(app)
      .post("/api/refunds/swipe")
      .set("Authorization", `Bearer ${token}`)
      .send({ swipeResultId: swipeId });
    expect(again.status).toBe(400);

    const himalaya = await query<{ id: string }>("SELECT id FROM rides_games WHERE fm_game_id = '1'");
    const tooMany = await request(app)
      .post("/api/refunds/ride")
      .set("Authorization", `Bearer ${token}`)
      .send({ cardMarking: "0511180352", rideGameId: himalaya.rows[0].id, quantity: 5 });
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error).toMatch(/cannot refund that many/);

    const rideRefund = await request(app)
      .post("/api/refunds/ride")
      .set("Authorization", `Bearer ${token}`)
      .send({ cardMarking: "0511180352", rideGameId: himalaya.rows[0].id, quantity: 2 });
    expect(rideRefund.status, JSON.stringify(rideRefund.body)).toBe(200);
    expect(rideRefund.body.mocked).toBe(true);
    expect(rideRefund.body.creditsRefunded).toBe(40);

    const skee = await query<{ id: string }>("SELECT id FROM rides_games WHERE fm_game_id = '3'");
    const arcade = await request(app)
      .post("/api/refunds/arcade")
      .set("Authorization", `Bearer ${token}`)
      .send({
        cardMarking: "0511180352",
        rideGameId: skee.rows[0].id,
        reason: "game credit error",
      });
    expect(arcade.status).toBe(200);
    expect(arcade.body.mocked).toBe(true);
    expect(arcade.body.cardMarking).toBe("0511180352");

    const numeric = await request(app)
      .post("/api/refunds/arcade")
      .set("Authorization", `Bearer ${token}`)
      .send({ cardMarking: 511180352, rideGameId: skee.rows[0].id, reason: "game credit error" });
    expect(numeric.status).toBe(400);

    const sameCardMerge = await request(app)
      .post("/api/cards/merge")
      .set("Authorization", `Bearer ${token}`)
      .send({ sourceCard: "0511180352", destinationCard: "0511180352" });
    expect(sameCardMerge.status).toBe(400);
    expect(sameCardMerge.body.error).toMatch(/must be different/);

    const storedCards = await query<{ card_marking: string }>(
      `SELECT card_marking FROM swipe_results
       UNION
       SELECT card_marking FROM ride_admissions
       UNION
       SELECT card_marking FROM refunds
       UNION
       SELECT source_card FROM merge_cards_history
       UNION
       SELECT destination_card FROM merge_cards_history`,
    );
    expect(storedCards.rows.every((row) => row.card_marking === "0511180352")).toBe(true);

    const manager = await request(app).post("/api/auth/login").send({ pin: "2468", deviceId: front?.id });
    const stats = await request(app)
      .post("/api/stats/daily")
      .set("Authorization", `Bearer ${manager.body.token}`)
      .send({});
    expect(stats.status).toBe(200);
    expect(stats.body.mocked).toBe(true);

    await request(app)
      .post(`/api/admissions/sessions/${sessionId}/exit`)
      .set("Authorization", `Bearer ${token}`)
      .send({});
  });

  it("charges a mocked admission and keeps the card marking as text", async () => {
    const devices = await request(app).get("/api/devices");
    const front = (devices.body.devices as Array<{ id: string; location: string }>).find(
      (device) => device.location === "Front Counter",
    );
    const login = await request(app).post("/api/auth/login").send({ pin: "1234", deviceId: front?.id });
    const token = login.body.token as string;

    const started = await request(app).post("/api/admissions/sessions").set("Authorization", `Bearer ${token}`).send({});
    expect(started.status).toBe(201);
    const sessionId = started.body.session.id as string;

    const charged = await request(app)
      .post("/api/admissions/charge")
      .set("Authorization", `Bearer ${token}`)
      .send({ sessionId, cardMarking: "0511180352", quantity: 2 });
    expect(charged.status).toBe(200);
    expect(charged.body.charge.mocked).toBe(true);
    expect(charged.body.charge.successes).toBe(2);
    expect(charged.body.admissions[0].card_marking).toBe("0511180352");
    expect(charged.body.admissionsReceived).toBe(2);

    const stored = await query<{ card_marking: string; payment_type: string; result_status: string }>(
      `SELECT card_marking, payment_type, result_status
       FROM swipe_results
       WHERE admission_id = $1
       ORDER BY created_at`,
      [charged.body.charge.admissionId],
    );
    expect(stored.rows).toHaveLength(2);
    expect(stored.rows[0]?.card_marking).toBe("0511180352");
    expect(stored.rows[0]?.payment_type).toBe("Credits");
    expect(stored.rows.every((row) => row.result_status === "SUCCESS")).toBe(true);

    const tooMany = await request(app)
      .post("/api/admissions/charge")
      .set("Authorization", `Bearer ${token}`)
      .send({ sessionId, cardMarking: "0511180352", quantity: 11 });
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error).toMatch(/Maximum 10/);

    const numericCard = await request(app)
      .post("/api/admissions/charge")
      .set("Authorization", `Bearer ${token}`)
      .send({ sessionId, cardMarking: 511180352, quantity: 1 });
    expect(numericCard.status).toBe(400);

    const drained = await request(app)
      .post("/api/admissions/charge")
      .set("Authorization", `Bearer ${token}`)
      .send({ sessionId, cardMarking: "0511180352", quantity: 5 });
    expect(drained.status).toBe(200);
    expect(drained.body.charge.successes).toBe(4);
    expect(drained.body.charge.failures).toBe(1);

    const emptyCard = await request(app)
      .post("/api/admissions/charge")
      .set("Authorization", `Bearer ${token}`)
      .send({ sessionId, cardMarking: "0511180352", quantity: 1 });
    expect(emptyCard.status).toBe(200);
    expect(emptyCard.body.charge.successes).toBe(0);
    expect(emptyCard.body.charge.message).toBe("Insufficient Credits");

    const exited = await request(app)
      .post(`/api/admissions/sessions/${sessionId}/exit`)
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(exited.status).toBe(200);
    expect(exited.body.deleted).toBe(false);

    const kept = await query("SELECT status FROM ride_sessions WHERE id = $1", [sessionId]);
    expect(kept.rows[0]?.status).toBe("closed");
  });

  it("deletes an empty ride session on exit and keeps history tables", async () => {
    const devices = await request(app).get("/api/devices");
    const front = (devices.body.devices as Array<{ id: string; location: string }>).find(
      (device) => device.location === "Front Counter",
    );
    const login = await request(app).post("/api/auth/login").send({ pin: "1234", deviceId: front?.id });
    const token = login.body.token as string;
    const started = await request(app).post("/api/admissions/sessions").set("Authorization", `Bearer ${token}`).send({});
    const sessionId = started.body.session.id as string;
    const exited = await request(app)
      .post(`/api/admissions/sessions/${sessionId}/exit`)
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(exited.body.deleted).toBe(true);
    const gone = await query("SELECT 1 FROM ride_sessions WHERE id = $1", [sessionId]);
    expect(gone.rowCount).toBe(0);
  });

  it("serves home merge history and previous sessions without login", async () => {
    const merges = await request(app).get("/api/history/merges");
    expect(merges.status).toBe(200);
    expect(Array.isArray(merges.body.merges)).toBe(true);
    expect(
      (merges.body.merges as Array<{ source_card?: string; destination_card?: string }>).every(
        (row) => row.source_card === "0511180352" && row.destination_card === "0511180352",
      ),
    ).toBe(true);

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
