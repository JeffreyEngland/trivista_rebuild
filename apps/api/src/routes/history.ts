import { Router } from "express";
import { query } from "../db.js";

export const historyRouter = Router();

historyRouter.get("/previous-sessions", async (_req, res) => {
  const result = await query(
    `SELECT s.id, s.started_at, s.status, r.name AS ride_name, r.credits,
            COUNT(a.id)::int AS admission_count
     FROM ride_sessions s
     LEFT JOIN rides_games r ON r.id = s.ride_game_id
     LEFT JOIN ride_admissions a ON a.session_id = s.id
     WHERE s.started_at < now() - interval '1 hour'
     GROUP BY s.id, r.name, r.credits
     HAVING COUNT(a.id) > 0
     ORDER BY s.started_at DESC
     LIMIT 4`,
  );
  res.json({ sessions: result.rows });
});

historyRouter.get("/merges", async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 4) || 4, 100);
  const result = await query(
    `SELECT m.id, m.source_card, m.destination_card, m.transferred_cash, m.transferred_tickets,
            m.status, m.created_at, e.name AS employee_name,
            (
              SELECT COUNT(*) FROM merge_cards_history newer
              WHERE newer.destination_card = m.destination_card
            ) AS destination_transfer_count
     FROM merge_cards_history m
     LEFT JOIN employees e ON e.id = m.employee_id
     WHERE m.created_at >= now() - interval '5 days'
     ORDER BY m.created_at DESC
     LIMIT $1`,
    [limit],
  );
  res.json({ merges: result.rows });
});
