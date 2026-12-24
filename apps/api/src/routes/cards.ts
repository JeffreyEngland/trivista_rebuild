import { Router } from "express";
import { normalizeCardMarking } from "../cards/marking.js";
import { query } from "../db.js";
import { getCardDetails, getCardHistory } from "../embed/client.js";
import { parseHistoryPageSize } from "../embed/xml.js";
import { VenueNetworkError } from "../filemaker/client.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";

export const cardsRouter = Router();

async function resolveEmbedIp(req: AuthedRequest): Promise<string> {
  const deviceId = (typeof req.query.deviceId === "string" && req.query.deviceId) || req.employee?.deviceId;
  if (deviceId) {
    const device = await query<{ embed_ip: string }>("SELECT embed_ip FROM devices WHERE id = $1", [deviceId]);
    if (device.rows[0]?.embed_ip) return device.rows[0].embed_ip;
  }
  const fallback = await query<{ embed_ip: string }>("SELECT embed_ip FROM devices ORDER BY location LIMIT 1");
  if (!fallback.rows[0]) {
    throw new Error("No device Embed IP is configured");
  }
  return fallback.rows[0].embed_ip;
}

cardsRouter.get("/:cardMarking/history", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const cardMarking = normalizeCardMarking(req.params.cardMarking);
    const pageRecords = parseHistoryPageSize(req.query.pageRecords);
    const embedIp = await resolveEmbedIp(req);
    const history = await getCardHistory(embedIp, cardMarking, pageRecords);
    res.json(history);
  } catch (error) {
    const status = error instanceof VenueNetworkError ? 502 : 400;
    res.status(status).json({ error: error instanceof Error ? error.message : "History lookup failed" });
  }
});

cardsRouter.get("/:cardMarking", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const cardMarking = normalizeCardMarking(req.params.cardMarking);
    const embedIp = await resolveEmbedIp(req);
    const details = await getCardDetails(embedIp, cardMarking);
    res.json(details);
  } catch (error) {
    const status = error instanceof VenueNetworkError ? 502 : 400;
    res.status(status).json({ error: error instanceof Error ? error.message : "Card lookup failed" });
  }
});
