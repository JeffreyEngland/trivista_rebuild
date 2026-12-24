import { Router } from "express";
import { query } from "../db.js";

export const ridesRouter = Router();

ridesRouter.get("/", async (req, res) => {
  const type = typeof req.query.type === "string" ? req.query.type : null;
  const result = await query(
    `SELECT id, fm_game_id, name, type, credits, swiper_id, active, synced_at
     FROM rides_games
     WHERE active = TRUE AND ($1::text IS NULL OR lower(type) = lower($1))
     ORDER BY name`,
    [type],
  );
  res.json({ rides: result.rows });
});

ridesRouter.get("/by-game/:fmGameId", async (req, res) => {
  const result = await query(
    `SELECT id, fm_game_id, name, type, credits, swiper_id, active, synced_at
     FROM rides_games WHERE fm_game_id = $1`,
    [req.params.fmGameId],
  );
  if (!result.rows[0]) {
    res.status(404).json({ error: "Attraction not found" });
    return;
  }
  res.json({ ride: result.rows[0] });
});

ridesRouter.get("/:id/rules", async (req, res) => {
  const result = await query(
    `SELECT id, rule_text, sort_order, synced_at
     FROM ride_rules
     WHERE ride_game_id = $1
     ORDER BY sort_order, rule_text`,
    [req.params.id],
  );
  res.json({ rules: result.rows });
});
