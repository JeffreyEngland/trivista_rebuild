import { Router } from "express";
import { query } from "../db.js";
import { fileMakerJobs, pushFileMakerScript, VenueNetworkError } from "../filemaker/client.js";
import { requireAuth, requireManager, type AuthedRequest } from "../middleware/auth.js";

export const statsRouter = Router();

statsRouter.use(requireAuth);

statsRouter.get("/daily", async (req, res) => {
  const date = typeof req.query.date === "string" && req.query.date ? req.query.date : null;
  const result = await query(
    `SELECT s.id, s.stats_date, s.fm_employee_id, s.employee_name, s.successful_swipes,
            s.parameter, s.mocked, s.pushed_at, g.name AS ride_name, g.fm_game_id
     FROM daily_ride_stats s
     LEFT JOIN rides_games g ON g.id = s.ride_game_id
     WHERE ($1::date IS NULL OR s.stats_date = $1::date)
     ORDER BY s.stats_date DESC, g.name, s.employee_name`,
    [date],
  );
  res.json({ stats: result.rows });
});

statsRouter.post("/daily", requireManager, async (req: AuthedRequest, res) => {
  try {
    const rideGameId = typeof req.body?.rideGameId === "string" ? req.body.rideGameId : null;
    const dateResult = await query<{ stats_date: string }>(
      `SELECT COALESCE($1::date, (CURRENT_DATE - 1))::text AS stats_date`,
      [typeof req.body?.date === "string" ? req.body.date : null],
    );
    const statsDate = dateResult.rows[0].stats_date;

    const rides = rideGameId
      ? await query<{ id: string; fm_game_id: string; name: string }>(
          "SELECT id, fm_game_id, name FROM rides_games WHERE id::text = $1 OR fm_game_id = $1",
          [rideGameId],
        )
      : await query<{ id: string; fm_game_id: string; name: string }>(
          "SELECT id, fm_game_id, name FROM rides_games WHERE active = TRUE AND lower(type) <> 'arcade'",
        );

    const pushed = [];
    for (const ride of rides.rows) {
      const counts = await query<{
        employee_id: string | null;
        fm_employee_id: string | null;
        employee_name: string | null;
        successful_swipes: string;
      }>(
        `SELECT w.employee_id, e.fm_employee_id, e.name AS employee_name, COUNT(*)::text AS successful_swipes
         FROM swipe_results w
         LEFT JOIN employees e ON e.id = w.employee_id
         WHERE w.ride_game_id = $1
           AND w.result_status = 'SUCCESS'
           AND w.refunded_at IS NULL
           AND w.created_at::date = $2::date
         GROUP BY w.employee_id, e.fm_employee_id, e.name
         ORDER BY e.name`,
        [ride.id, statsDate],
      );

      const statsBlob = counts.rows
        .map((row) => `${row.fm_employee_id ?? "0"},${row.successful_swipes}`)
        .join("_");
      const parameter = `${statsDate}_${ride.fm_game_id}_${statsBlob}`;
      await pushFileMakerScript(fileMakerJobs.dailyRideStats(parameter));

      await query("DELETE FROM daily_ride_stats WHERE stats_date = $1 AND ride_game_id = $2", [statsDate, ride.id]);
      for (const row of counts.rows) {
        await query(
          `INSERT INTO daily_ride_stats (
             stats_date, ride_game_id, employee_id, fm_employee_id, employee_name,
             successful_swipes, parameter, mocked, pushed_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7, TRUE, now())`,
          [
            statsDate,
            ride.id,
            row.employee_id,
            row.fm_employee_id,
            row.employee_name,
            Number(row.successful_swipes),
            parameter,
          ],
        );
      }
      if (counts.rows.length === 0) {
        await query(
          `INSERT INTO daily_ride_stats (
             stats_date, ride_game_id, employee_id, fm_employee_id, employee_name,
             successful_swipes, parameter, mocked, pushed_at
           ) VALUES ($1,$2,NULL,NULL,NULL,0,$3, TRUE, now())`,
          [statsDate, ride.id, parameter],
        );
      }
      pushed.push({
        ride: ride.name,
        fmGameId: ride.fm_game_id,
        parameter,
        employees: counts.rows.length,
        mocked: true,
      });
    }

    res.json({ ok: true, mocked: true, date: statsDate, results: pushed });
  } catch (error) {
    const status = error instanceof VenueNetworkError ? 502 : 500;
    res.status(status).json({ error: error instanceof Error ? error.message : "Daily stats failed" });
  }
});
