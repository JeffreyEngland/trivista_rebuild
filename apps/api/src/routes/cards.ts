import { Router } from "express";
import { isLikelyCardMarking, normalizeCardMarking } from "../cards/marking.js";
import { query } from "../db.js";
import { getCardDetails, getCardHistory, LiveChargeDisabledError, mergeCards } from "../embed/client.js";
import { parseHistoryPageSize } from "../embed/xml.js";
import { fileMakerJobs, pushFileMakerScript, VenueNetworkError } from "../filemaker/client.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import type { Request } from "express";

export const cardsRouter = Router();

async function resolveEmbedIp(req: Request): Promise<string> {
  const deviceId = typeof req.query.deviceId === "string" ? req.query.deviceId : null;
  if (deviceId) {
    const device = await query<{ embed_ip: string }>("SELECT embed_ip FROM devices WHERE id = $1", [deviceId]);
    if (device.rows[0]?.embed_ip) return device.rows[0].embed_ip;
  }
  const fallback = await query<{ embed_ip: string }>(
    "SELECT embed_ip FROM devices WHERE embed_ip = '192.168.1.99' OR location = 'Front Counter' ORDER BY location LIMIT 1",
  );
  if (!fallback.rows[0]) {
    throw new Error("No device Embed IP is configured");
  }
  return fallback.rows[0].embed_ip;
}

function requireTextCard(value: unknown): string {
  if (typeof value === "number") {
    throw new Error("Card markings must be provided as text, not numbers");
  }
  const marking = normalizeCardMarking(value);
  if (!isLikelyCardMarking(marking)) {
    throw new Error("Invalid card length");
  }
  return marking;
}

cardsRouter.post("/merge", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const employee = req.employee;
    if (!employee) {
      res.status(401).json({ error: "Login required" });
      return;
    }
    const sourceCard = requireTextCard(req.body?.sourceCard);
    const destinationCard = requireTextCard(req.body?.destinationCard);
    if (sourceCard === destinationCard) {
      res.status(400).json({ error: "Original and destination cards must be different" });
      return;
    }
    if (!employee.deviceId) {
      res.status(400).json({ error: "This iPad has no device assignment" });
      return;
    }
    const device = await query<{ embed_ip: string; rides_id: string | null }>(
      "SELECT embed_ip, rides_id FROM devices WHERE id = $1",
      [employee.deviceId],
    );
    if (!device.rows[0]) {
      res.status(400).json({ error: "Device not found" });
      return;
    }
    const source = await getCardDetails(device.rows[0].embed_ip, sourceCard);
    const cash = Number(source.cash ?? 0);
    const bonus = Number(source.bonus ?? 0);
    const tickets = Number(source.tickets ?? 0);
    if (cash + bonus < 1 && tickets < 1) {
      res.status(400).json({ error: "Original card has no credits or tickets to transfer" });
      return;
    }
    const merged = await mergeCards({
      embedIp: device.rows[0].embed_ip,
      sourceCard,
      destinationCard,
      cashierName: employee.name,
      terminalName: device.rows[0].rides_id ?? "merge",
    });
    const saved = await query<{ id: string }>(
      `INSERT INTO merge_cards_history (
         device_id, employee_id, source_card, destination_card,
         transferred_cash, transferred_bonus, transferred_tickets, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,'SUCCESS')
       RETURNING id`,
      [
        employee.deviceId,
        employee.id,
        sourceCard,
        destinationCard,
        merged.transferredCash,
        merged.transferredBonus,
        merged.transferredTickets,
      ],
    );
    const count = await query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM merge_cards_history WHERE destination_card = $1",
      [destinationCard],
    );
    const destinationCount = Number(count.rows[0]?.count ?? 1);
    if (destinationCount > 1) {
      const parameter = `${destinationCount}_${destinationCard}_${employee.name}_${merged.transferredCash}_${merged.transferredTickets}_${device.rows[0].rides_id ?? ""}`;
      await pushFileMakerScript(fileMakerJobs.repeatTransfer(parameter));
      await query("UPDATE merge_cards_history SET reported_to_fm_at = now() WHERE id = $1", [saved.rows[0].id]);
    }
    res.json({
      ok: true,
      mocked: true,
      mergeId: saved.rows[0].id,
      sourceCard,
      destinationCard,
      transferredCash: merged.transferredCash,
      transferredBonus: merged.transferredBonus,
      transferredTickets: merged.transferredTickets,
      destinationCount,
      currentBalance: merged.currentBalance,
    });
  } catch (error) {
    const status =
      error instanceof LiveChargeDisabledError ? 503 : error instanceof VenueNetworkError ? 502 : 400;
    res.status(status).json({ error: error instanceof Error ? error.message : "Merge failed" });
  }
});

cardsRouter.get("/:cardMarking/history", async (req, res) => {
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

cardsRouter.get("/:cardMarking", async (req, res) => {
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
