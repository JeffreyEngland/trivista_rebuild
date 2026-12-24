export function sanitizeCardMarking(value: string): string {
  return value.replace(/[^\d]/g, "").slice(0, 10);
}

export function shouldAutoCommitCard(value: string): boolean {
  return value.length === 8 || value.length === 10;
}
