import { Router } from "express";
import { config } from "../config.js";
import { VenueNetworkError } from "../filemaker/client.js";
import {
  getSyncStatus,
  syncEmployees,
  syncRideRules,
  syncRides,
  syncShifts,
} from "../filemaker/sync.js";
import { requireAuth, requireManager } from "../middleware/auth.js";

export const syncRouter = Router();

syncRouter.use(requireAuth, requireManager);

syncRouter.get("/status", async (_req, res) => {
  res.json({
    filemakerMock: config.filemaker.mock,
    embedMock: config.embed.mock,
    jobs: await getSyncStatus(),
  });
});

async function runJob(res: import("express").Response, job: () => Promise<unknown>) {
  try {
    const result = await job();
    res.json({ ok: true, result, mocked: config.filemaker.mock });
  } catch (error) {
    const status = error instanceof VenueNetworkError ? 502 : 500;
    res.status(status).json({
      ok: false,
      error: error instanceof Error ? error.message : "Sync failed",
    });
  }
}

syncRouter.post("/employees", async (_req, res) => {
  await runJob(res, syncEmployees);
});

syncRouter.post("/shifts", async (_req, res) => {
  await runJob(res, syncShifts);
});

syncRouter.post("/rides", async (_req, res) => {
  await runJob(res, syncRides);
});

syncRouter.post("/ride-rules", async (req, res) => {
  const fmGameId = typeof req.body?.fmGameId === "string" ? req.body.fmGameId : undefined;
  await runJob(res, () => syncRideRules(fmGameId));
});

syncRouter.post("/all", async (_req, res) => {
  try {
    const employees = await syncEmployees();
    const shifts = await syncShifts();
    const rides = await syncRides();
    const rideRules = await syncRideRules();
    res.json({ ok: true, mocked: config.filemaker.mock, results: [employees, shifts, rides, rideRules] });
  } catch (error) {
    const status = error instanceof VenueNetworkError ? 502 : 500;
    res.status(status).json({
      ok: false,
      error: error instanceof Error ? error.message : "Sync failed",
    });
  }
});
