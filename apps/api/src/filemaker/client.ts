import { config } from "../config.js";
import { extractDelimitedPayload } from "./parse.js";
import { MOCK_EMPLOYEE_XML, MOCK_RIDES_XML, MOCK_SHIFTS_XML, mockRideRulesXml } from "./fixtures.js";

export type FileMakerScriptRequest = {
  database: string;
  layout: string;
  script: string;
  scriptParam?: string;
};

export class VenueNetworkError extends Error {
  readonly status = 502;
  constructor(message: string) {
    super(message);
    this.name = "VenueNetworkError";
  }
}

function basicAuthHeader(user: string, password: string): string {
  return `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`;
}

export function buildFileMakerXmlUrl(request: FileMakerScriptRequest): string {
  const params = new URLSearchParams();
  params.set("-db", request.database);
  params.set("-lay", request.layout);
  params.set("-script", request.script);
  if (request.scriptParam) {
    params.set("-script.param", request.scriptParam);
  }
  params.set("-findany", "");
  return `http://${config.filemaker.host}/fmi/xml/fmresultset.xml?${params.toString()}`;
}

function mockXmlFor(request: FileMakerScriptRequest): string {
  if (request.script === "xml_get_employee_info") return MOCK_EMPLOYEE_XML;
  if (request.script === "xml_get_employee_breaks") return MOCK_SHIFTS_XML;
  if (request.script === "get_all_games") return MOCK_RIDES_XML;
  if (request.script === "get_ride_rules") return mockRideRulesXml(request.scriptParam ?? "");
  if (
    request.script === "xml_save_refund" ||
    request.script === "process_daily_ride" ||
    request.script === "transfer_cards_process"
  ) {
    return `<?xml version="1.0" encoding="UTF-8"?><fmresultset><error code="0"/><resultset count="1" fetch-size="1"><record><field name="result"><data>SUCCESS</data></field></record></resultset></fmresultset>`;
  }
  throw new Error(`No FileMaker mock for script ${request.script}`);
}

export async function fetchFileMakerPayload(request: FileMakerScriptRequest): Promise<string> {
  if (config.filemaker.mock) {
    return extractDelimitedPayload(mockXmlFor(request));
  }

  if (!config.filemaker.user || !config.filemaker.password) {
    throw new VenueNetworkError(
      "FileMaker credentials are not configured. Set FILEMAKER_USER and FILEMAKER_PASSWORD in .env.",
    );
  }

  const url = buildFileMakerXmlUrl(request);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.filemaker.timeoutMs);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: basicAuthHeader(config.filemaker.user, config.filemaker.password),
      },
      signal: controller.signal,
    });
    const xml = await response.text();
    if (!response.ok) {
      throw new VenueNetworkError(`FileMaker XML request failed with HTTP ${response.status}`);
    }
    return extractDelimitedPayload(xml);
  } catch (error) {
    if (error instanceof VenueNetworkError) throw error;
    const reason = error instanceof Error ? error.message : "unknown error";
    throw new VenueNetworkError(
      `FileMaker Server at ${config.filemaker.host} is unreachable from this host (${reason}). Sync requires the venue LAN.`,
    );
  } finally {
    clearTimeout(timer);
  }
}

function fileMakerMockEnabled(): boolean {
  return (
    config.filemaker.mock ||
    ["1", "true", "yes", "on"].includes((process.env.FILEMAKER_MOCK ?? "").toLowerCase())
  );
}

export async function pushFileMakerScript(request: FileMakerScriptRequest): Promise<{ mocked: boolean; ok: boolean }> {
  if (fileMakerMockEnabled()) {
    void mockXmlFor(request);
    return { mocked: true, ok: true };
  }

  // Phase 3 reporting stays mocked. Live FileMaker writes are refused in this build.
  throw new VenueNetworkError(
    "Live FileMaker refund, stats, and merge reporting is disabled. Set FILEMAKER_MOCK=true for Phase 3.",
  );
}

export const fileMakerJobs = {
  employees: {
    database: "employee_management",
    layout: "xml",
    script: "xml_get_employee_info",
  },
  shifts: {
    database: "employee_management",
    layout: "xml",
    script: "xml_get_employee_breaks",
  },
  rides: {
    database: "redemption",
    layout: "GAMES_scripted",
    script: "get_all_games",
  },
  rideRules: (fmGameId: string): FileMakerScriptRequest => ({
    database: "redemption",
    layout: "GAMES_scripted",
    script: "get_ride_rules",
    scriptParam: fmGameId,
  }),
  arcadeRefund: (scriptParam: string): FileMakerScriptRequest => ({
    database: "redemption",
    layout: "MOBILE_REFUND_HISTORY_scripted",
    script: "xml_save_refund",
    scriptParam,
  }),
  dailyRideStats: (scriptParam: string): FileMakerScriptRequest => ({
    database: "Redemption",
    layout: "RIDE_STATISTICS_scripted",
    script: "process_daily_ride",
    scriptParam,
  }),
  repeatTransfer: (scriptParam: string): FileMakerScriptRequest => ({
    database: "Redemption",
    layout: "MERGE_CARDS_HISTORY",
    script: "transfer_cards_process",
    scriptParam,
  }),
} as const;
