import { XMLParser } from "fast-xml-parser";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: false,
  parseTagValue: false,
  isArray: (name) => ["record", "field", "data", "error"].includes(name),
});

export function decodeXmlEntities(value: string): string {
  return value
    .replaceAll("&#13;", "\r")
    .replaceAll("&#10;", "\n")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function collectDataValues(node: unknown, out: string[]): void {
  if (node == null) return;
  if (typeof node === "string" || typeof node === "number") {
    out.push(String(node));
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectDataValues(item, out);
    return;
  }
  if (typeof node === "object") {
    const record = node as Record<string, unknown>;
    if ("data" in record) collectDataValues(record.data, out);
    for (const [key, value] of Object.entries(record)) {
      if (key === "data") continue;
      if (typeof value === "object") collectDataValues(value, out);
    }
  }
}

export function extractFileMakerError(xml: string): string | null {
  const parsed = parser.parse(xml) as Record<string, unknown>;
  const root = (parsed.fmresultset ?? parsed) as Record<string, unknown>;
  const errors = root.error;
  if (!errors) return null;
  const list = Array.isArray(errors) ? errors : [errors];
  for (const item of list) {
    if (item && typeof item === "object") {
      const code = String((item as Record<string, unknown>)["@_code"] ?? "");
      if (code && code !== "0") {
        return `FileMaker error ${code}`;
      }
    }
  }
  const match = xml.match(/<error[^>]*code="([^"]+)"/i);
  if (match && match[1] !== "0") {
    return `FileMaker error ${match[1]}`;
  }
  return null;
}

export function extractDelimitedPayload(xml: string): string {
  const error = extractFileMakerError(xml);
  if (error) {
    throw new Error(error);
  }
  const parsed = parser.parse(xml) as Record<string, unknown>;
  const values: string[] = [];
  collectDataValues(parsed, values);
  const payload = values.map((value) => decodeXmlEntities(value)).find((value) => value.trim().length > 0);
  return payload ?? "";
}

/**
 * Spec: rows split on `|`, columns on `,`.
 * Live employee_management scripts emit paragraph/newline-separated rows.
 * Accept both so Phase 1 sync works against the documented XML interface.
 */
export function splitDelimitedRows(payload: string): string[][] {
  const normalized = payload.replaceAll("\r\n", "\n").replaceAll("\r", "\n").replaceAll("¶", "\n").trim();
  if (!normalized) return [];

  const rowSeparator = normalized.includes("|") && !normalized.includes("\n") ? "|" : /\n|\|/;
  return normalized
    .split(rowSeparator)
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => row.split(",").map((column) => column.trim()));
}

export type EmployeeImportRow = {
  firstName: string;
  lastName: string;
  loginName: string;
  pin: string;
  privilegeLevel: string;
  fmEmployeeId: string;
};

export function parseEmployeeRows(payload: string): EmployeeImportRow[] {
  return splitDelimitedRows(payload)
    .filter((columns) => columns.length >= 6)
    .map((columns) => {
      const fmEmployeeId = columns[columns.length - 1] ?? "";
      const privilegeLevel = columns[columns.length - 2] ?? "Level_4";
      const pin = columns[columns.length - 3] ?? "";
      const loginName = columns[columns.length - 4] ?? "";
      const lastName = columns[columns.length - 5] ?? "";
      const firstName = columns.slice(0, columns.length - 5).join(", ");
      return {
        firstName,
        lastName,
        loginName,
        pin,
        privilegeLevel,
        fmEmployeeId,
      };
    })
    .filter((row) => row.fmEmployeeId && row.pin);
}

export type ShiftImportRow = {
  fmEmployeeId: string;
  shiftDate: string;
  startTime: string;
  endTime: string;
  breakStart: string;
  breakEnd: string;
  timeOfDay: string;
  jobAssignment: string;
  cleanupDuty: string;
  employeeName: string;
  section: string;
};

export function parseShiftRows(payload: string): ShiftImportRow[] {
  return splitDelimitedRows(payload)
    .filter((columns) => columns.length >= 11)
    .map((columns) => ({
      fmEmployeeId: columns[0] ?? "",
      shiftDate: columns[1] ?? "",
      startTime: columns[2] ?? "",
      endTime: columns[3] ?? "",
      breakStart: columns[4] ?? "",
      breakEnd: columns[5] ?? "",
      timeOfDay: columns[6] ?? "",
      jobAssignment: columns[7] ?? "",
      cleanupDuty: columns[8] ?? "",
      employeeName: columns[9] ?? "",
      section: columns[10] ?? "",
    }))
    .filter((row) => row.fmEmployeeId || row.employeeName);
}

export type RideImportRow = {
  fmGameId: string;
  name: string;
  type: string;
  credits: number;
  swiperId: string;
  active: boolean;
};

export function parseRideRows(payload: string): RideImportRow[] {
  return splitDelimitedRows(payload)
    .filter((columns) => columns.length >= 2)
    .map((columns) => ({
      fmGameId: columns[0] ?? "",
      name: columns[1] ?? "",
      type: columns[2] || "Ride",
      credits: Number(columns[3] ?? 0) || 0,
      swiperId: columns[4] ?? columns[0] ?? "",
      active: !["0", "false", "no", "inactive"].includes((columns[5] ?? "1").toLowerCase()),
    }))
    .filter((row) => row.fmGameId && row.name);
}

export type RideRuleImportRow = {
  fmGameId?: string;
  ruleText: string;
  sortOrder: number;
};

export function parseRideRuleRows(payload: string, fallbackGameId?: string): RideRuleImportRow[] {
  return splitDelimitedRows(payload)
    .filter((columns) => columns.length >= 1)
    .map((columns, index) => {
      if (columns.length >= 3 && fallbackGameId == null) {
        return {
          fmGameId: columns[0],
          ruleText: columns[1] ?? "",
          sortOrder: Number(columns[2] ?? index) || index,
        };
      }
      if (columns.length >= 2 && /^\d+$/.test(columns[0] ?? "") && fallbackGameId) {
        return {
          fmGameId: fallbackGameId,
          ruleText: columns[1] ?? "",
          sortOrder: Number(columns[0]) || index,
        };
      }
      return {
        fmGameId: fallbackGameId ?? columns[0],
        ruleText: columns.length >= 2 ? columns[1] ?? columns[0] ?? "" : columns[0] ?? "",
        sortOrder: Number(columns[columns.length - 1]) || index,
      };
    })
    .filter((row) => row.ruleText);
}

export function formatBreakInfo(breakStart: string, breakEnd: string, jobAssignment: string, cleanupDuty: string): string {
  const parts = [
    breakStart || breakEnd ? `Break ${[breakStart, breakEnd].filter(Boolean).join("–")}` : "",
    jobAssignment,
    cleanupDuty,
  ].filter(Boolean);
  return parts.join(" · ");
}
