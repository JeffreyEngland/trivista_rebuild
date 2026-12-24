import { Router } from "express";
import { isNumericPin, verifyPin } from "../auth/pins.js";
import { createSession, deleteSession } from "../auth/session.js";
import { query } from "../db.js";
import { config } from "../config.js";
import { resetMockEmbedState } from "../embed/fixtures.js";
import { refreshShiftsIfStale } from "../filemaker/sync.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";

export const authRouter = Router();

authRouter.post("/login", async (req, res) => {
  const pin = String(req.body?.pin ?? "");
  const deviceId = req.body?.deviceId ? String(req.body.deviceId) : null;

  if (!isNumericPin(pin)) {
    res.status(400).json({ error: "Enter a 4-digit PIN" });
    return;
  }

  const employees = await query<{
    id: string;
    fm_employee_id: string;
    name: string;
    role: string;
    privilege_level: string;
    login_code_hash: string;
  }>("SELECT id, fm_employee_id, name, role, privilege_level, login_code_hash FROM employees WHERE active = TRUE");

  const matches = [];
  for (const employee of employees.rows) {
    if (await verifyPin(pin, employee.login_code_hash)) {
      matches.push(employee);
    }
  }

  if (matches.length !== 1) {
    res.status(401).json({ error: "PIN not recognized" });
    return;
  }

  const employee = matches[0];
  await refreshShiftsIfStale(30);
  // A new attendant session starts the designated test card at 125 credits.
  if (config.embed.mock) resetMockEmbedState();
  const token = await createSession(employee.id, deviceId);
  res.json({
    token,
    employee: {
      id: employee.id,
      fmEmployeeId: employee.fm_employee_id,
      name: employee.name,
      role: employee.role,
      privilegeLevel: employee.privilege_level,
    },
  });
});

authRouter.post("/logout", requireAuth, async (req: AuthedRequest, res) => {
  if (req.sessionToken) {
    await deleteSession(req.sessionToken);
  }
  if (config.embed.mock) resetMockEmbedState();
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, async (req: AuthedRequest, res) => {
  res.json({ employee: req.employee });
});
