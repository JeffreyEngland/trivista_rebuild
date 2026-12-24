import cors from "cors";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";
import { query } from "./db.js";
import { authRouter } from "./routes/auth.js";
import { cardsRouter } from "./routes/cards.js";
import { devicesRouter } from "./routes/devices.js";
import { ridesRouter } from "./routes/rides.js";
import { shiftsRouter } from "./routes/shifts.js";
import { historyRouter } from "./routes/history.js";
import { syncRouter } from "./routes/sync.js";
import { admissionsRouter } from "./routes/admissions.js";
import { refundsRouter } from "./routes/refunds.js";
import { statsRouter } from "./routes/stats.js";

export function createApp() {
  const app = express();
  app.use(cors({ origin: config.corsOrigin, credentials: false }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", async (_req, res) => {
    try {
      await query("SELECT 1");
      res.json({
        ok: true,
        phase: 3,
        filemakerMock: config.filemaker.mock,
        embedMock: config.embed.mock,
      });
    } catch (error) {
      res.status(500).json({ ok: false, error: error instanceof Error ? error.message : "Database unavailable" });
    }
  });

  app.use("/api/auth", authRouter);
  app.use("/api/devices", devicesRouter);
  app.use("/api/rides", ridesRouter);
  app.use("/api/shifts", shiftsRouter);
  app.use("/api/cards", cardsRouter);
  app.use("/api/history", historyRouter);
  app.use("/api/sync", syncRouter);
  app.use("/api/admissions", admissionsRouter);
  app.use("/api/refunds", refundsRouter);
  app.use("/api/stats", statsRouter);

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  if (config.webDist && fs.existsSync(config.webDist)) {
    app.use(express.static(config.webDist));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(config.webDist, "index.html"));
    });
  }

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(error);
    res.status(500).json({ error: "Unexpected server error" });
  });

  return app;
}
