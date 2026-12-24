import { Router } from "express";
import { parseRideRefundQuantity, requireRefundReason } from "../admissions/refundQuantity.js";
import { isLikelyCardMarking, normalizeCardMarking } from "../cards/marking.js";
import { query } from "../db.js";
import { LiveChargeDisabledError, refundAddPlay, refundAdjust } from "../embed/client.js";
import { VenueNetworkError, fileMakerJobs, pushFileMakerScript } from "../filemaker/client.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { notifyRefund } from "../notify/pushover.js";

export const refundsRouter = Router();

refundsRouter.use(requireAuth);

function requireTextCard(value: unknown): string {
  if (typeof value === "number") {
    throw new Error("Card markings must be provided as text, not numbers");
  }
  const marking = normalizeCardMarking(value);
  if (!isLikelyCardMarking(marking)) {
    throw new Error("Invalid card length");
  }
  return marking;
}

function statusFrom(error: unknown): number {
  if (error instanceof LiveChargeDisabledError) return 503;
  if (error instanceof VenueNetworkError) return 502;
  return 400;
}

async function deviceContext(deviceId: string | null) {
  if (!deviceId) throw new Error("This iPad has no device assignment");
  const device = await query<{
    id: string;
    embed_ip: string;
    location: string;
    rides_id: string | null;
  }>("SELECT id, embed_ip, location, rides_id FROM devices WHERE id = $1", [deviceId]);
  if (!device.rows[0]) throw new Error("Device not found");
  return device.rows[0];
}

refundsRouter.get("/", async (req: AuthedRequest, res) => {
  const limit = Math.min(Number(req.query.limit ?? 20) || 20, 100);
  const result = await query(
    `SELECT r.id, r.kind, r.card_marking, r.quantity, r.credits_refunded, r.payment_type,
            r.reason, r.embed_command, r.result_status, r.created_at,
            g.name AS ride_name, e.name AS employee_name
     FROM refunds r
     LEFT JOIN rides_games g ON g.id = r.ride_game_id
     LEFT JOIN employees e ON e.id = r.employee_id
     ORDER BY r.created_at DESC
     LIMIT $1`,
    [limit],
  );
  res.json({ refunds: result.rows });
});

refundsRouter.post("/swipe", async (req: AuthedRequest, res) => {
  try {
    const employee = req.employee;
    if (!employee) {
      res.status(401).json({ error: "Login required" });
      return;
    }
    const swipeId = String(req.body?.swipeResultId ?? "");
    if (!swipeId) {
      res.status(400).json({ error: "swipeResultId is required" });
      return;
    }
    const swipe = await query<{
      id: string;
      admission_id: string;
      card_marking: string;
      payment_type: string | null;
      credits_charged: string | null;
      result_status: string;
      refunded_at: Date | null;
      ride_game_id: string | null;
      ride_name: string | null;
      session_id: string;
    }>(
      `SELECT w.id, w.admission_id, w.card_marking, w.payment_type, w.credits_charged::text,
              w.result_status, w.refunded_at, w.ride_game_id, g.name AS ride_name, a.session_id
       FROM swipe_results w
       JOIN ride_admissions a ON a.id = w.admission_id
       LEFT JOIN rides_games g ON g.id = w.ride_game_id
       WHERE w.id = $1`,
      [swipeId],
    );
    const row = swipe.rows[0];
    if (!row) {
      res.status(404).json({ error: "Swipe result not found" });
      return;
    }
    if (row.result_status !== "SUCCESS") {
      res.status(400).json({ error: "Only a successful swipe can be refunded" });
      return;
    }
    if (row.refunded_at) {
      res.status(400).json({ error: "This swipe was already refunded" });
      return;
    }

    const device = await deviceContext(employee.deviceId);
    const paymentType = row.payment_type ?? "Credits";
    let command: "adjust" | "add_play" | "none" = "adjust";
    let embedResult: Awaited<ReturnType<typeof refundAdjust>> | null = null;

    if (paymentType === "Time Play" || paymentType === "Timed Play") {
      command = "none";
    } else if (paymentType === "Play Privilige" || paymentType === "Play Privilege") {
      command = "add_play";
      embedResult = await refundAddPlay({
        embedIp: device.embed_ip,
        cardMarking: row.card_marking,
        cashierName: employee.name,
        terminalName: row.ride_name ?? device.location,
      });
    } else {
      embedResult = await refundAdjust({
        embedIp: device.embed_ip,
        cardMarking: row.card_marking,
        displayCredits: Number(row.credits_charged ?? 0),
        cashierName: employee.name,
        terminalName: row.ride_name ?? device.location,
      });
    }

    if (embedResult && !embedResult.success) {
      await query(
        `INSERT INTO refunds (
           kind, device_id, employee_id, swipe_result_id, ride_game_id, card_marking, quantity,
           credits_refunded, payment_type, embed_command, result_status, fail_reason, raw_response
         ) VALUES ('swipe',$1,$2,$3,$4,$5,1,$6,$7,$8,'FAILED',$9,$10::jsonb)`,
        [
          device.id,
          employee.id,
          row.id,
          row.ride_game_id,
          row.card_marking,
          Number(row.credits_charged ?? 0),
          paymentType,
          command,
          embedResult.failReason,
          JSON.stringify(embedResult),
        ],
      );
      res.status(400).json({ error: embedResult.failReason || "Refund failed", mocked: true });
      return;
    }

    await query("UPDATE swipe_results SET refunded_at = now() WHERE id = $1", [row.id]);
    const credits = command === "adjust" ? Number(row.credits_charged ?? 0) : 0;
    const saved = await query<{ id: string }>(
      `INSERT INTO refunds (
         kind, device_id, employee_id, swipe_result_id, ride_game_id, card_marking, quantity,
         credits_refunded, payment_type, embed_command, result_status, raw_response
       ) VALUES ('swipe',$1,$2,$3,$4,$5,1,$6,$7,$8,'SUCCESS',$9::jsonb)
       RETURNING id`,
      [
        device.id,
        employee.id,
        row.id,
        row.ride_game_id,
        row.card_marking,
        credits,
        paymentType,
        command,
        JSON.stringify(embedResult ?? { mocked: true, command: "none", paymentType }),
      ],
    );

    if (credits > 0) {
      await notifyRefund(`${row.ride_name ?? device.location} refunded ${credits} credits`);
    }

    res.json({
      ok: true,
      mocked: true,
      refundId: saved.rows[0].id,
      command,
      cardMarking: row.card_marking,
      creditsRefunded: credits,
      sessionId: row.session_id,
      balance: embedResult
        ? { cash: embedResult.cash, bonus: embedResult.bonus, tickets: embedResult.tickets }
        : null,
    });
  } catch (error) {
    res.status(statusFrom(error)).json({ error: error instanceof Error ? error.message : "Refund failed" });
  }
});

refundsRouter.post("/ride", async (req: AuthedRequest, res) => {
  try {
    const employee = req.employee;
    if (!employee) {
      res.status(401).json({ error: "Login required" });
      return;
    }
    const cardMarking = requireTextCard(req.body?.cardMarking);
    const quantity = parseRideRefundQuantity(req.body?.quantity);
    const rideGameId = String(req.body?.rideGameId ?? "");
    if (!rideGameId) {
      res.status(400).json({ error: "rideGameId is required" });
      return;
    }
    const ride = await query<{ id: string; name: string; credits: string }>(
      "SELECT id, name, credits::text FROM rides_games WHERE id::text = $1 OR fm_game_id = $1",
      [rideGameId],
    );
    if (!ride.rows[0]) {
      res.status(404).json({ error: "Ride not found" });
      return;
    }
    const device = await deviceContext(employee.deviceId);
    const credits = Number(ride.rows[0].credits) * quantity;
    const embedResult = await refundAdjust({
      embedIp: device.embed_ip,
      cardMarking,
      displayCredits: credits,
      cashierName: employee.name,
      terminalName: ride.rows[0].name,
    });
    if (!embedResult.success) {
      res.status(400).json({ error: embedResult.failReason || "Refund failed", mocked: true });
      return;
    }
    const saved = await query<{ id: string }>(
      `INSERT INTO refunds (
         kind, device_id, employee_id, ride_game_id, card_marking, quantity,
         credits_refunded, payment_type, embed_command, result_status, raw_response
       ) VALUES ('ride',$1,$2,$3,$4,$5,$6,'Credits','adjust','SUCCESS',$7::jsonb)
       RETURNING id`,
      [device.id, employee.id, ride.rows[0].id, cardMarking, quantity, credits, JSON.stringify(embedResult)],
    );
    await notifyRefund(`${ride.rows[0].name} refunded ${credits} credits`);
    res.json({
      ok: true,
      mocked: true,
      refundId: saved.rows[0].id,
      cardMarking,
      quantity,
      creditsRefunded: credits,
      balance: { cash: embedResult.cash, bonus: embedResult.bonus, tickets: embedResult.tickets },
    });
  } catch (error) {
    res.status(statusFrom(error)).json({ error: error instanceof Error ? error.message : "Ride refund failed" });
  }
});

refundsRouter.post("/arcade", async (req: AuthedRequest, res) => {
  try {
    const employee = req.employee;
    if (!employee) {
      res.status(401).json({ error: "Login required" });
      return;
    }
    const cardMarking = requireTextCard(req.body?.cardMarking);
    const reason = requireRefundReason(req.body?.reason);
    const rideGameId = String(req.body?.rideGameId ?? "");
    if (!rideGameId) {
      res.status(400).json({ error: "Select a game before refunding" });
      return;
    }
    const ride = await query<{ id: string; name: string; credits: string; fm_game_id: string }>(
      "SELECT id, name, credits::text, fm_game_id FROM rides_games WHERE id::text = $1 OR fm_game_id = $1",
      [rideGameId],
    );
    if (!ride.rows[0]) {
      res.status(404).json({ error: "Game not found" });
      return;
    }
    const device = await deviceContext(employee.deviceId);
    const credits = Number(ride.rows[0].credits);
    const embedResult = await refundAdjust({
      embedIp: device.embed_ip,
      cardMarking,
      displayCredits: credits,
      cashierName: employee.name,
      terminalName: "Mobile Refund",
    });
    if (!embedResult.success) {
      res.status(400).json({ error: embedResult.failReason || "Something went wrong", mocked: true });
      return;
    }

    const parameter = `${ride.rows[0].fm_game_id}_${cardMarking}_${employee.fmEmployeeId}_${reason}_${device.id}`;
    await pushFileMakerScript(fileMakerJobs.arcadeRefund(parameter));

    const saved = await query<{ id: string }>(
      `INSERT INTO refunds (
         kind, device_id, employee_id, ride_game_id, card_marking, quantity,
         credits_refunded, payment_type, reason, embed_command, result_status, raw_response, reported_to_fm_at
       ) VALUES ('arcade',$1,$2,$3,$4,1,$5,'Credits',$6,'adjust','SUCCESS',$7::jsonb, now())
       RETURNING id`,
      [
        device.id,
        employee.id,
        ride.rows[0].id,
        cardMarking,
        credits,
        reason,
        JSON.stringify({ ...embedResult, filemaker: { mocked: true, script: "xml_save_refund", parameter } }),
      ],
    );
    await notifyRefund(`Mobile Refund refunded ${credits} credits`);
    res.json({
      ok: true,
      mocked: true,
      refundId: saved.rows[0].id,
      cardMarking,
      creditsRefunded: credits,
      gameName: ride.rows[0].name,
      balance: { cash: embedResult.cash, bonus: embedResult.bonus, tickets: embedResult.tickets },
    });
  } catch (error) {
    res.status(statusFrom(error)).json({ error: error instanceof Error ? error.message : "Arcade refund failed" });
  }
});
