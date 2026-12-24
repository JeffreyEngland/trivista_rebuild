import { Router } from "express";
import { query } from "../db.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";

export const shiftsRouter = Router();

shiftsRouter.get("/", requireAuth, async (req: AuthedRequest, res) => {
  const date = typeof req.query.date === "string" && req.query.date ? req.query.date : new Date().toISOString().slice(0, 10);
  const mine = req.query.mine === "1" || req.query.mine === "true";
  const section = typeof req.query.section === "string" && req.query.section ? req.query.section : null;
  const period = typeof req.query.period === "string" && req.query.period ? req.query.period.toUpperCase() : null;

  const result = await query(
    `SELECT id, shift_date, employee_id, fm_employee_id, employee_name, section,
            start_time, end_time, break_info, time_of_day, job_assignment, cleanup_duty, synced_at
     FROM today_shifts
     WHERE shift_date = $1
       AND ($2::uuid IS NULL OR employee_id = $2 OR fm_employee_id = $3)
       AND ($4::text IS NULL OR section = $4)
       AND (
         $5::text IS NULL
         OR ($5 = 'AM' AND (time_of_day IS NULL OR lower(time_of_day) IN ('am', 'day')))
         OR ($5 = 'PM' AND lower(time_of_day) IN ('pm', 'night'))
       )
     ORDER BY section, start_time, employee_name`,
    [date, mine ? req.employee?.id ?? null : null, mine ? req.employee?.fmEmployeeId ?? null : null, section, period],
  );
  res.json({ date, shifts: result.rows });
});
