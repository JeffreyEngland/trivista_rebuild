import { Router } from "express";
import { query } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

export const shiftsRouter = Router();

shiftsRouter.get("/", requireAuth, async (req, res) => {
  const date = typeof req.query.date === "string" && req.query.date ? req.query.date : new Date().toISOString().slice(0, 10);
  const result = await query(
    `SELECT id, shift_date, employee_id, fm_employee_id, employee_name, section,
            start_time, end_time, break_info, time_of_day, job_assignment, cleanup_duty, synced_at
     FROM today_shifts
     WHERE shift_date = $1
     ORDER BY section, start_time, employee_name`,
    [date],
  );
  res.json({ date, shifts: result.rows });
});
