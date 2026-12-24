import { XMLParser } from "fast-xml-parser";

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
  parseTagValue: false,
});

export function isSuccessStatus(value: unknown): boolean {
  return String(value ?? "").trim().toLowerCase() === "success";
}

function tryParseJson(text: string): unknown | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function normalizeEmbedResponse(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { status: "FAILED", message: "Empty Embed response", raw };
  }

  const json = tryParseJson(trimmed);
  if (json && typeof json === "object") {
    const record = json as Record<string, unknown>;
    const status = record.status ?? record.Status ?? record.result ?? record.Result;
    return {
      ...record,
      status: status == null ? record.status : String(status),
      success: status == null ? undefined : isSuccessStatus(status),
    };
  }

  if (trimmed.startsWith("<")) {
    const parsed = xmlParser.parse(trimmed) as Record<string, unknown>;
    const status =
      parsed.status ??
      parsed.Status ??
      (parsed.response as Record<string, unknown> | undefined)?.status ??
      (parsed.query as Record<string, unknown> | undefined)?.status;
    return {
      ...parsed,
      status: status == null ? undefined : String(status),
      success: status == null ? undefined : isSuccessStatus(status),
      format: "xml",
    };
  }

  return { status: "FAILED", message: "Unrecognized Embed response", raw: trimmed };
}

export function asCardDetails(normalized: Record<string, unknown>, cardMarking: string) {
  return {
    cardMarking,
    status: normalized.status ?? (normalized.success ? "SUCCESS" : "UNKNOWN"),
    success: normalized.success ?? isSuccessStatus(normalized.status),
    cash: normalized.cash ?? normalized.Cash ?? normalized.balance ?? null,
    bonus: normalized.bonus ?? normalized.Bonus ?? null,
    tickets: normalized.tickets ?? normalized.Tickets ?? normalized.etickets ?? null,
    timePlay: normalized.time_play ?? normalized.timePlay ?? null,
    playPrivileges: normalized.play_privileges ?? normalized.playPrivileges ?? normalized.privileges ?? [],
    raw: normalized,
  };
}

export function asCardHistory(normalized: Record<string, unknown>, cardMarking: string) {
  const history =
    normalized.history ??
    normalized.History ??
    normalized.records ??
    normalized.card_history ??
    normalized.data ??
    [];
  return {
    cardMarking,
    status: normalized.status ?? (normalized.success === false ? "FAILED" : "SUCCESS"),
    success: normalized.success ?? (normalized.status == null ? true : isSuccessStatus(normalized.status)),
    history: Array.isArray(history) ? history : [history],
    raw: normalized,
  };
}
