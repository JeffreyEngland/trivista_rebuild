export const MAX_SWIPES = 10;

export function parseSwipeQuantity(value: unknown): number {
  if (value == null || value === "") return 1;
  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error("Quantity must be a whole number from 1 to 10");
  }
  if (parsed > MAX_SWIPES) {
    throw new Error("Maximum 10 swipes at one time");
  }
  return parsed;
}
