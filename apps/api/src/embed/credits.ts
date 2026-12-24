/**
 * Legacy Embed scripts divide stored credits by 10 before sending and
 * multiply XML refund amounts by 10 when reading responses.
 * Mock charges keep display credits. Refund XML uses Embed units.
 */
export function creditsToEmbedUnits(credits: number): number {
  return credits / 10;
}

export function creditsFromEmbedUnits(units: number): number {
  return units * 10;
}
