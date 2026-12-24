/** Card markings stay strings. Never parse them as integers. */
export function normalizeCardMarking(value: unknown): string {
  if (typeof value === "number") {
    throw new Error("Card markings must be provided as text, not numbers");
  }
  if (typeof value !== "string") {
    throw new Error("Card marking is required");
  }
  const marking = value.trim();
  if (!marking) {
    throw new Error("Card marking is required");
  }
  if (!/^\d{8,10}$/.test(marking) && !/^\d+$/.test(marking)) {
    // Accept scanned text that is numeric; keep the raw digit string.
    if (!/^[\dA-Za-z-]+$/.test(marking)) {
      throw new Error("Card marking contains unsupported characters");
    }
  }
  return marking;
}

export function isLikelyCardMarking(value: string): boolean {
  return /^\d{8}$/.test(value) || /^\d{10}$/.test(value);
}
