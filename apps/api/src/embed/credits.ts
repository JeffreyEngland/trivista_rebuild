/**
 * Legacy Embed scripts divide stored credits by 10 before sending and
 * multiply XML refund amounts by 10 when reading responses.
 * Phase 1 does not charge, refund, or merge; this helper is centralized
 * so later phases share one conversion.
 */
export function creditsToEmbedUnits(credits: number): number {
  return credits / 10;
}

export function creditsFromEmbedUnits(units: number): number {
  return units * 10;
}
