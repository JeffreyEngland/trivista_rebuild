import { config } from "../config.js";
import { VenueNetworkError } from "../filemaker/client.js";
import { creditsFromEmbedUnits, creditsToEmbedUnits } from "./credits.js";
import {
  mockAddPlay,
  mockAdjustCredits,
  mockCardDetails,
  mockCardHistory,
  mockMergeCards,
  mockVirtualSwipe,
} from "./fixtures.js";
import { asCardDetails, asCardHistory, isSuccessStatus, normalizeEmbedResponse } from "./normalize.js";
import {
  buildAddPlayQuery,
  buildAdjustQuery,
  buildCardDetailsQuery,
  buildCardHistoryQuery,
  buildVirtualSwipeQuery,
  type HistoryPageSize,
} from "./xml.js";

const READ_ONLY_FUNCTIONS = new Set(["get_card_details", "history"]);

export class LiveChargeDisabledError extends Error {
  readonly status = 503;
  constructor() {
    super("Live Embed charges, refunds, and merges are disabled. Phase 3 money operations run only when EMBED_MOCK=true.");
    this.name = "LiveChargeDisabledError";
  }
}

export function assertMockChargesOnly(mock = config.embed.mock): void {
  if (!mock) {
    throw new LiveChargeDisabledError();
  }
}

export function assertMockMoneyOpsOnly(mock = config.embed.mock): void {
  assertMockChargesOnly(mock);
}

export function buildEmbedUrl(embedIp: string, operation: "get_card_details" | "history", xmlQuery: string): string {
  if (!READ_ONLY_FUNCTIONS.has(operation)) {
    throw new Error("Live Embed client is read-only for charges, refunds, and merges");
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

export type VirtualSwipeCharge = {
  xmlQuery: string;
  gameId: string;
  swipes: number;
  virtualSwipeType: "attraction";
  mocked: true;
  raw: ReturnType<typeof mockVirtualSwipe>;
};

export async function virtualSwipe(
  embedIp: string,
  cardMarking: string,
  gameId: string,
  swipes: number,
  creditsPerSwipe: number,
): Promise<VirtualSwipeCharge> {
  assertMockChargesOnly();
  const xmlQuery = buildVirtualSwipeQuery(cardMarking, gameId);
  // Phase 3 never POSTs virtual_swipe to a real Embed host, even if credentials exist.
  void embedIp;
  const raw = mockVirtualSwipe(cardMarking, creditsPerSwipe, swipes);
  return {
    xmlQuery,
    gameId,
    swipes,
    virtualSwipeType: "attraction",
    mocked: true,
    raw,
  };
}

export type MockRefundResult = {
  mocked: true;
  function: "refund";
  command: "adjust" | "add_play" | "none";
  xmlQuery: string;
  success: boolean;
  failReason: string | null;
  cash: number;
  bonus: number;
  tickets: number;
  raw: Record<string, unknown>;
};

function asRefundResult(
  rawXml: string,
  xmlQuery: string,
  command: MockRefundResult["command"],
): MockRefundResult {
  const normalized = normalizeEmbedResponse(rawXml);
  const nested =
    (normalized.adjust as Record<string, unknown> | undefined) ??
    (normalized.add_play as Record<string, unknown> | undefined) ??
    normalized;
  const status = nested.result ?? nested.status ?? normalized.status;
  const success = isSuccessStatus(status);
  return {
    mocked: true,
    function: "refund",
    command,
    xmlQuery,
    success,
    failReason: nested.fail_reason ? String(nested.fail_reason) : null,
    cash: creditsFromEmbedUnits(Number(nested.cash_balance ?? 0)),
    bonus: creditsFromEmbedUnits(Number(nested.bonus_balance ?? 0)),
    tickets: Number(nested.etickets ?? 0),
    raw: normalized,
  };
}

export async function refundAdjust(options: {
  embedIp: string;
  cardMarking: string;
  displayCredits: number;
  cashierName: string;
  terminalName: string;
  displayBonus?: number;
  tickets?: number;
}): Promise<MockRefundResult> {
  assertMockMoneyOpsOnly();
  const xmlQuery = buildAdjustQuery({
    cardMarking: options.cardMarking,
    cashAdj: creditsToEmbedUnits(options.displayCredits),
    bonusAdj: creditsToEmbedUnits(options.displayBonus ?? 0),
    eticketsAdj: options.tickets ?? 0,
    cashierName: options.cashierName,
    terminalName: options.terminalName,
  });
  // Never POST adjust to a real Embed host in this mocked Phase 3 build.
  void options.embedIp;
  const rawXml = mockAdjustCredits(
    options.cardMarking,
    options.displayCredits,
    options.displayBonus ?? 0,
    options.tickets ?? 0,
  );
  return asRefundResult(rawXml, xmlQuery, "adjust");
}

export async function refundAddPlay(options: {
  embedIp: string;
  cardMarking: string;
  cashierName: string;
  terminalName: string;
  gameCategories?: number;
}): Promise<MockRefundResult> {
  assertMockMoneyOpsOnly();
  const start = new Date();
  const end = new Date(start.getTime() + 5 * 365 * 24 * 60 * 60 * 1000);
  const stamp = (value: Date) => value.toISOString().slice(0, 19).replace("T", " ");
  const xmlQuery = buildAddPlayQuery({
    cardMarking: options.cardMarking,
    playCount: 1,
    gameCategories: options.gameCategories ?? 32,
    playStart: stamp(start),
    playEnd: stamp(end),
    cashierName: options.cashierName,
    terminalName: options.terminalName,
  });
  void options.embedIp;
  return asRefundResult(mockAddPlay(options.cardMarking, 1), xmlQuery, "add_play");
}

export async function mergeCards(options: {
  embedIp: string;
  sourceCard: string;
  destinationCard: string;
  cashierName: string;
  terminalName: string;
}) {
  assertMockMoneyOpsOnly();
  const source = mockCardDetails(options.sourceCard);
  const xmlQuery = buildAdjustQuery({
    cardMarking: options.sourceCard,
    cashAdj: creditsToEmbedUnits(-Number(source.cash)),
    bonusAdj: creditsToEmbedUnits(-Number(source.bonus)),
    eticketsAdj: -Number(source.tickets),
    cashierName: options.cashierName,
    terminalName: options.terminalName,
    cardMarking2: options.destinationCard,
  });
  void options.embedIp;
  const raw = mockMergeCards(options.sourceCard, options.destinationCard);
  return {
    mocked: true as const,
    function: "merge_cards" as const,
    xmlQuery,
    sourceCard: options.sourceCard,
    destinationCard: options.destinationCard,
    success: raw.success,
    transferredCash: raw.transferred.cash,
    transferredBonus: raw.transferred.bonus,
    transferredTickets: raw.transferred.tickets,
    currentBalance: raw.currentBalance,
    raw,
  };
}
