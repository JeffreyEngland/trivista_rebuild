export const MAX_RIDE_REFUND = 4;
export const MIN_ARCADE_REASON = 5;

export function parseRideRefundQuantity(value: unknown): number {
  if (value == null || value === "") return 1;
  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error("Quantity must be a whole number from 1 to 4");
  }
  if (parsed > MAX_RIDE_REFUND) {
    throw new Error("You cannot refund that many at once");
  }
  return parsed;
}

export function requireRefundReason(value: unknown): string {
  const reason = String(value ?? "").trim();
  if (reason.length < MIN_ARCADE_REASON) {
    throw new Error("Before processing a refund a reason must be entered");
  }
  return reason;
}
