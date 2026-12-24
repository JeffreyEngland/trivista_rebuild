import { config } from "../config.js";
import { VenueNetworkError } from "../filemaker/client.js";
import { mockCardDetails, mockCardHistory } from "./fixtures.js";
import { asCardDetails, asCardHistory, normalizeEmbedResponse } from "./normalize.js";
import {
  buildCardDetailsQuery,
  buildCardHistoryQuery,
  type HistoryPageSize,
} from "./xml.js";

const READ_ONLY_FUNCTIONS = new Set(["get_card_details", "history"]);

export function buildEmbedUrl(embedIp: string, operation: "get_card_details" | "history", xmlQuery: string): string {
  if (!READ_ONLY_FUNCTIONS.has(operation)) {
    throw new Error("Phase 1 Embed client is read-only");
  }
  const params = new URLSearchParams();
  params.set("token", config.embed.token);
  params.set("username", config.embed.username);
  params.set("password", config.embed.password);
  params.set("function", operation);
  params.set("query", xmlQuery);
  return `http://${embedIp}:8888/embed/process_json.php/?${params.toString()}`;
}

async function postEmbed(embedIp: string, operation: "get_card_details" | "history", xmlQuery: string): Promise<string> {
  if (!config.embed.token || !config.embed.username || !config.embed.password) {
    throw new VenueNetworkError(
      "Embed credentials are not configured. Set EMBED_TOKEN, EMBED_USERNAME, and EMBED_PASSWORD in .env.",
    );
  }

  const url = buildEmbedUrl(embedIp, operation, xmlQuery);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.embed.timeoutMs);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: controller.signal,
    });
    const body = await response.text();
    if (!response.ok) {
      throw new VenueNetworkError(`Embed request failed with HTTP ${response.status}`);
    }
    return body;
  } catch (error) {
    if (error instanceof VenueNetworkError) throw error;
    const reason = error instanceof Error ? error.message : "unknown error";
    throw new VenueNetworkError(
      `Embed server at ${embedIp}:8888 is unreachable from this host (${reason}). Live card lookups require the venue LAN.`,
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function getCardDetails(embedIp: string, cardMarking: string) {
  const xmlQuery = buildCardDetailsQuery(cardMarking);
  if (config.embed.mock) {
    const normalized = normalizeEmbedResponse(JSON.stringify(mockCardDetails(cardMarking)));
    return asCardDetails(normalized, cardMarking);
  }
  const raw = await postEmbed(embedIp, "get_card_details", xmlQuery);
  return asCardDetails(normalizeEmbedResponse(raw), cardMarking);
}

export async function getCardHistory(embedIp: string, cardMarking: string, pageRecords: HistoryPageSize) {
  const xmlQuery = buildCardHistoryQuery(cardMarking, pageRecords);
  if (config.embed.mock) {
    const normalized = normalizeEmbedResponse(JSON.stringify(mockCardHistory(cardMarking, pageRecords)));
    return asCardHistory(normalized, cardMarking);
  }
  const raw = await postEmbed(embedIp, "history", xmlQuery);
  return asCardHistory(normalizeEmbedResponse(raw), cardMarking);
}
