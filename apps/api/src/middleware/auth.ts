import type { NextFunction, Request, Response } from "express";
import { getSessionEmployee, isManager, type SessionEmployee } from "../auth/session.js";

export type AuthedRequest = Request & {
  employee?: SessionEmployee & { deviceId: string | null };
  sessionToken?: string;
};

function readToken(req: Request): string | null {
  const header = req.header("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  return null;
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = readToken(req);
  if (!token) {
    res.status(401).json({ error: "Login required" });
    return;
  }
  const employee = await getSessionEmployee(token);
  if (!employee) {
    res.status(401).json({ error: "Session expired" });
    return;
  }
  req.employee = employee;
  req.sessionToken = token;
  next();
}

export function requireManager(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.employee || !isManager(req.employee.privilegeLevel)) {
    res.status(403).json({ error: "Manager access required" });
    return;
  }
  next();
}
