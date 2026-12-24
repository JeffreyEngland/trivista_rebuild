export type HistoryPageSize = 10 | 25 | 50 | 100;

export const HISTORY_PAGE_SIZES: HistoryPageSize[] = [10, 25, 50, 100];

export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function buildCardDetailsQuery(cardMarking: string): string {
  const marking = escapeXml(cardMarking);
  return `<query><card_marking>${marking}</card_marking><etickets>1</etickets><accumulative>1</accumulative></query>`;
}

export function buildVirtualSwipeQuery(cardMarking: string, gameId: string): string {
  const marking = escapeXml(cardMarking);
  const game = escapeXml(gameId);
  return `<virtual_swipe><card_marking>${marking}</card_marking><game_id>${game}</game_id></virtual_swipe>`;
}

export function buildCardHistoryQuery(cardMarking: string, pageRecords: HistoryPageSize = 50): string {
  if (!HISTORY_PAGE_SIZES.includes(pageRecords)) {
    throw new Error("page_records must be 10, 25, 50, or 100");
  }
  const marking = escapeXml(cardMarking);
  return `<card_history><card_marking>${marking}</card_marking><page_records>${pageRecords}</page_records></card_history>`;
}

export function parseHistoryPageSize(value: unknown): HistoryPageSize {
  const parsed = Number(value ?? 50);
  if (parsed === 10 || parsed === 25 || parsed === 50 || parsed === 100) {
    return parsed;
  }
  throw new Error("page_records must be 10, 25, 50, or 100");
}
