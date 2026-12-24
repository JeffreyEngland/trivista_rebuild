import { Router } from "express";
import { query } from "../db.js";
import { requireAuth, requireManager, type AuthedRequest } from "../middleware/auth.js";

export const devicesRouter = Router();

devicesRouter.get("/", async (_req, res) => {
  const result = await query(
    `SELECT id, name, location, rides_id, embed_ip, scan_type, camera_location,
            admission_timeout_sec, mode, created_at, updated_at
     FROM devices
     ORDER BY CASE location
       WHEN 'Front Counter' THEN 0
       WHEN 'Bar' THEN 1
       WHEN 'Mini Golf' THEN 2
       ELSE 3
     END, name`,
  );
  res.json({ devices: result.rows });
});

devicesRouter.get("/:id", async (req, res) => {
  const result = await query(
    `SELECT id, name, location, rides_id, embed_ip, scan_type, camera_location,
            admission_timeout_sec, mode, created_at, updated_at
     FROM devices WHERE id = $1`,
    [req.params.id],
  );
  if (!result.rows[0]) {
    res.status(404).json({ error: "Device not found" });
    return;
  }
  res.json({ device: result.rows[0] });
});

devicesRouter.patch("/:id", requireAuth, requireManager, async (req: AuthedRequest, res) => {
  const allowed = ["name", "location", "rides_id", "embed_ip", "scan_type", "camera_location", "admission_timeout_sec", "mode"];
  const updates: string[] = [];
  const values: unknown[] = [];

  for (const key of allowed) {
    if (req.body?.[key] !== undefined) {
      values.push(req.body[key]);
      updates.push(`${key} = $${values.length}`);
    }
  }

  if (!updates.length) {
    res.status(400).json({ error: "No device fields to update" });
    return;
  }

  values.push(req.params.id);
  const result = await query(
    `UPDATE devices SET ${updates.join(", ")}, updated_at = now()
     WHERE id = $${values.length}
     RETURNING id, name, location, rides_id, embed_ip, scan_type, camera_location, admission_timeout_sec, mode, updated_at`,
    values,
  );
  if (!result.rows[0]) {
    res.status(404).json({ error: "Device not found" });
    return;
  }
  res.json({ device: result.rows[0] });
});
