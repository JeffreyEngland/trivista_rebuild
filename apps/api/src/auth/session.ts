import crypto from "node:crypto";
import { query } from "../db.js";

const SESSION_HOURS = 12;

export type SessionEmployee = {
  id: string;
  fmEmployeeId: string;
  name: string;
  role: string;
  privilegeLevel: string;
};

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createSession(employeeId: string, deviceId?: string | null): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  await query(
    `INSERT INTO auth_sessions (employee_id, device_id, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + ($4 || ' hours')::interval)`,
    [employeeId, deviceId ?? null, hashToken(token), String(SESSION_HOURS)],
  );
  return token;
}

export async function getSessionEmployee(token: string): Promise<(SessionEmployee & { deviceId: string | null }) | null> {
  const result = await query<{
    id: string;
    fm_employee_id: string;
    name: string;
    role: string;
    privilege_level: string;
    device_id: string | null;
  }>(
    `SELECT e.id, e.fm_employee_id, e.name, e.role, e.privilege_level, s.device_id
     FROM auth_sessions s
     JOIN employees e ON e.id = s.employee_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND e.active = TRUE`,
    [hashToken(token)],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    fmEmployeeId: row.fm_employee_id,
    name: row.name,
    role: row.role,
    privilegeLevel: row.privilege_level,
    deviceId: row.device_id,
  };
}

export async function deleteSession(token: string): Promise<void> {
  await query("DELETE FROM auth_sessions WHERE token_hash = $1", [hashToken(token)]);
}

export function isManager(privilegeLevel: string): boolean {
  const value = privilegeLevel.trim().toLowerCase().replaceAll(" ", "_");
  return ["level_1", "level_2", "level_3"].includes(value);
}
