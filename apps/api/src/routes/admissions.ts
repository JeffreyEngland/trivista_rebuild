import { Router } from "express";
import { parseSwipeQuantity } from "../admissions/quantity.js";
import { isLikelyCardMarking, normalizeCardMarking } from "../cards/marking.js";
import { query, withTransaction } from "../db.js";
import { LiveChargeDisabledError, virtualSwipe } from "../embed/client.js";
import { VenueNetworkError } from "../filemaker/client.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";

export const admissionsRouter = Router();

admissionsRouter.use(requireAuth);

type SessionRow = {
  id: string;
  device_id: string | null;
  employee_id: string | null;
  ride_game_id: string | null;
  started_at: Date;
  ended_at: Date | null;
  status: string;
  ride_name: string | null;
  ride_credits: string | null;
  swiper_id: string | null;
  embed_ip: string | null;
  admission_timeout_sec: number | null;
};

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

async function loadSession(sessionId: string): Promise<SessionRow | null> {
  const result = await query<SessionRow>(
    `SELECT s.id, s.device_id, s.employee_id, s.ride_game_id, s.started_at, s.ended_at, s.status,
            r.name AS ride_name, r.credits::text AS ride_credits, r.swiper_id,
            d.embed_ip, d.admission_timeout_sec
     FROM ride_sessions s
     LEFT JOIN rides_games r ON r.id = s.ride_game_id
     LEFT JOIN devices d ON d.id = s.device_id
     WHERE s.id = $1`,
    [sessionId],
  );
  return result.rows[0] ?? null;
}

async function sessionPayload(sessionId: string) {
  const session = await loadSession(sessionId);
  if (!session) return null;
  const admissions = await query(
    `SELECT a.id, a.card_marking, a.quantity, a.status, a.created_at,
            COALESCE(
              json_agg(
                json_build_object(
                  'id', w.id,
                  'card_marking', w.card_marking,
                  'payment_type', w.payment_type,
                  'credits_charged', w.credits_charged,
                  'result_status', w.result_status,
                  'refunded_at', w.refunded_at,
                  'created_at', w.created_at
                )
                ORDER BY w.created_at
              ) FILTER (WHERE w.id IS NOT NULL),
              '[]'
            ) AS swipes
     FROM ride_admissions a
     LEFT JOIN swipe_results w ON w.admission_id = a.id
     WHERE a.session_id = $1
     GROUP BY a.id
     ORDER BY a.created_at`,
    [sessionId],
  );
  const received = admissions.rows.reduce((sum, row) => {
    const swipes = Array.isArray(row.swipes) ? row.swipes : [];
    return sum + swipes.filter((swipe: { result_status?: string }) => swipe.result_status === "SUCCESS").length;
  }, 0);
  return {
    session: {
      id: session.id,
      status: session.status,
      startedAt: session.started_at,
      endedAt: session.ended_at,
      rideGameId: session.ride_game_id,
      rideName: session.ride_name,
      credits: session.ride_credits,
      swiperId: session.swiper_id,
      admissionTimeoutSec: session.admission_timeout_sec ?? 90,
    },
    admissions: admissions.rows,
    admissionsReceived: received,
  };
}

function assertOpenSession(session: SessionRow, employeeId: string) {
  if (session.status !== "open") {
    throw new Error("This ride session is closed");
  }
  if (session.employee_id && session.employee_id !== employeeId) {
    throw new Error("This ride session belongs to another attendant");
  }
}

admissionsRouter.post("/sessions", async (req: AuthedRequest, res) => {
  try {
    const employee = req.employee;
    if (!employee) {
      res.status(401).json({ error: "Login required" });
      return;
    }
    const deviceId = employee.deviceId;
    if (!deviceId) {
      res.status(400).json({ error: "This iPad has no device assignment" });
      return;
    }
    const device = await query<{ id: string; rides_id: string | null; mode: string }>(
      "SELECT id, rides_id, mode FROM devices WHERE id = $1",
      [deviceId],
    );
    const assigned = device.rows[0];
    if (!assigned?.rides_id || assigned.mode !== "Rides") {
      res.status(400).json({ error: "This iPad is not assigned to a ride" });
      return;
    }
    const ride = await query<{ id: string; swiper_id: string | null }>(
      "SELECT id, swiper_id FROM rides_games WHERE fm_game_id = $1 AND active = TRUE",
      [assigned.rides_id],
    );
    if (!ride.rows[0]) {
      res.status(400).json({ error: "Assigned ride was not found" });
      return;
    }
    if (!ride.rows[0].swiper_id) {
      res.status(400).json({ error: "This ride has no Embed swiper id" });
      return;
    }
    const created = await query<{ id: string }>(
      `INSERT INTO ride_sessions (device_id, employee_id, ride_game_id, status)
       VALUES ($1, $2, $3, 'open')
       RETURNING id`,
      [deviceId, employee.id, ride.rows[0].id],
    );
    const payload = await sessionPayload(created.rows[0].id);
    res.status(201).json(payload);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Could not start ride session" });
  }
});

admissionsRouter.get("/sessions/:id", async (req: AuthedRequest, res) => {
  const payload = await sessionPayload(req.params.id);
  if (!payload) {
    res.status(404).json({ error: "Ride session not found" });
    return;
  }
  res.json(payload);
});

admissionsRouter.post("/sessions/:id/exit", async (req: AuthedRequest, res) => {
  try {
    const employee = req.employee;
    if (!employee) {
      res.status(401).json({ error: "Login required" });
      return;
    }
    const session = await loadSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: "Ride session not found" });
      return;
    }
    assertOpenSession(session, employee.id);
    const count = await query<{ count: string }>(
      "SELECT count(*)::text AS count FROM ride_admissions WHERE session_id = $1",
      [session.id],
    );
    if (Number(count.rows[0]?.count ?? 0) === 0) {
      await query("DELETE FROM ride_sessions WHERE id = $1", [session.id]);
      res.json({ ok: true, deleted: true });
      return;
    }
    await query(
      `UPDATE ride_sessions
       SET status = 'closed', ended_at = now()
       WHERE id = $1`,
      [session.id],
    );
    res.json({ ok: true, deleted: false });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Could not exit admission" });
  }
});

async function chargeAdmission(options: {
  employeeId: string;
  deviceId: string | null;
  sessionId: string;
  cardMarking: string;
  quantity: number;
  admissionId?: string;
}) {
  const session = await loadSession(options.sessionId);
  if (!session) {
    const error = new Error("Ride session not found");
    (error as Error & { status?: number }).status = 404;
    throw error;
  }
  assertOpenSession(session, options.employeeId);
  if (!session.swiper_id || !session.embed_ip) {
    throw new Error("Ride swiper or Embed IP is missing");
  }
  const credits = Number(session.ride_credits ?? 0);

  return withTransaction(async (client) => {
    let admissionId = options.admissionId ?? null;
    if (admissionId) {
      const existing = await client.query<{ id: string; quantity: number; card_marking: string; session_id: string }>(
        "SELECT id, quantity, card_marking, session_id FROM ride_admissions WHERE id = $1 FOR UPDATE",
        [admissionId],
      );
      const admission = existing.rows[0];
      if (!admission || admission.session_id !== session.id) {
        throw new Error("Admission not found");
      }
      if (admission.card_marking !== options.cardMarking) {
        throw new Error("Card marking does not match this admission");
      }
      if (admission.quantity + options.quantity > 10) {
        throw new Error("Maximum 10 swipes at one time");
      }
    } else {
      const created = await client.query<{ id: string }>(
        `INSERT INTO ride_admissions (session_id, card_marking, quantity, status)
         VALUES ($1, $2, $3, 'pending')
         RETURNING id`,
        [session.id, options.cardMarking, options.quantity],
      );
      admissionId = created.rows[0].id;
    }

    const charge = await virtualSwipe(
      session.embed_ip!,
      options.cardMarking,
      session.swiper_id!,
      options.quantity,
      credits,
    );

    let successes = 0;
    for (const swipe of charge.raw.virtualSwipe) {
      const success = swipe.result === "success";
      if (success) successes += 1;
      await client.query(
        `INSERT INTO swipe_results (
           admission_id, device_id, employee_id, ride_game_id, card_marking,
           payment_type, credits_charged, result_status, raw_response
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
        [
          admissionId,
          options.deviceId ?? session.device_id,
          options.employeeId,
          session.ride_game_id,
          options.cardMarking,
          swipe.payment_type,
          swipe.credits_charged,
          success ? "SUCCESS" : "FAILED",
          JSON.stringify({
            mocked: true,
            function: "virtual_swipe",
            virtual_swipe_type: charge.virtualSwipeType,
            swipes: charge.swipes,
            game_id: charge.gameId,
            xml: charge.xmlQuery,
            swipe,
            currentBalance: charge.raw.currentBalance,
            preBalance: charge.raw.preBalance,
          }),
        ],
      );
    }

    const status = successes === options.quantity ? "charged" : successes === 0 ? "failed" : "partial";
    if (options.admissionId) {
      await client.query(
        `UPDATE ride_admissions
         SET quantity = quantity + $2, status = $3
         WHERE id = $1`,
        [admissionId, options.quantity, status],
      );
    } else {
      await client.query("UPDATE ride_admissions SET status = $2 WHERE id = $1", [admissionId, status]);
    }

    return {
      admissionId,
      successes,
      failures: options.quantity - successes,
      charge,
    };
  });
}

admissionsRouter.post("/charge", async (req: AuthedRequest, res) => {
  try {
    const employee = req.employee;
    if (!employee) {
      res.status(401).json({ error: "Login required" });
      return;
    }
    const sessionId = String(req.body?.sessionId ?? "");
    if (!sessionId) {
      res.status(400).json({ error: "sessionId is required" });
      return;
    }
    const cardMarking = requireTextCard(req.body?.cardMarking);
    const quantity = parseSwipeQuantity(req.body?.quantity);
    const result = await chargeAdmission({
      employeeId: employee.id,
      deviceId: employee.deviceId,
      sessionId,
      cardMarking,
      quantity,
    });
    const payload = await sessionPayload(sessionId);
    res.status(200).json({
      ...payload,
      charge: {
        admissionId: result.admissionId,
        successes: result.successes,
        failures: result.failures,
        mocked: true,
        message: result.successes === 0 ? "Insufficient Credits" : null,
      },
    });
  } catch (error) {
    const status =
      error instanceof LiveChargeDisabledError
        ? 503
        : error instanceof VenueNetworkError
          ? 502
          : (error as Error & { status?: number }).status ?? 400;
    res.status(status).json({ error: error instanceof Error ? error.message : "Charge failed" });
  }
});

admissionsRouter.post("/:admissionId/swipe", async (req: AuthedRequest, res) => {
  try {
    const employee = req.employee;
    if (!employee) {
      res.status(401).json({ error: "Login required" });
      return;
    }
    const admission = await query<{ session_id: string; card_marking: string }>(
      "SELECT session_id, card_marking FROM ride_admissions WHERE id = $1",
      [req.params.admissionId],
    );
    if (!admission.rows[0]) {
      res.status(404).json({ error: "Admission not found" });
      return;
    }
    const result = await chargeAdmission({
      employeeId: employee.id,
      deviceId: employee.deviceId,
      sessionId: admission.rows[0].session_id,
      cardMarking: admission.rows[0].card_marking,
      quantity: 1,
      admissionId: req.params.admissionId,
    });
    const payload = await sessionPayload(admission.rows[0].session_id);
    res.status(200).json({
      ...payload,
      charge: {
        admissionId: result.admissionId,
        successes: result.successes,
        failures: result.failures,
        mocked: true,
        message: result.successes === 0 ? "Insufficient Credits" : null,
      },
    });
  } catch (error) {
    const status = error instanceof LiveChargeDisabledError ? 503 : 400;
    res.status(status).json({ error: error instanceof Error ? error.message : "Add swipe failed" });
  }
});
