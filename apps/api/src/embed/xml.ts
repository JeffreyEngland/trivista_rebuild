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

export function buildAdjustQuery(options: {
  cardMarking: string;
  cashAdj: number;
  bonusAdj?: number;
  eticketsAdj?: number;
  cashierName: string;
  terminalName: string;
  cardMarking2?: string;
}): string {
  const marking = escapeXml(options.cardMarking);
  const cashier = escapeXml(options.cashierName);
  const terminal = escapeXml(options.terminalName);
  const destination = options.cardMarking2 ? `<cardMarking2>${escapeXml(options.cardMarking2)}</cardMarking2>` : "";
  return (
    `<adjust><card_marking>${marking}</card_marking>${destination}` +
    `<cash_adj>${options.cashAdj}</cash_adj>` +
    `<bonus_adj>${options.bonusAdj ?? 0}</bonus_adj>` +
    `<etickets_adj>${options.eticketsAdj ?? 0}</etickets_adj>` +
    `<freegames>0</freegames><dailyfree_games>0</dailyfree_games><delayedfree_games>0</delayedfree_games>` +
    `<cashier_name>${cashier}</cashier_name><terminal_name>${terminal}</terminal_name>` +
    `<reference_id>1</reference_id></adjust>`
  );
}

export function buildAddPlayQuery(options: {
  cardMarking: string;
  playCount?: number;
  gameCategories: number;
  playStart: string;
  playEnd: string;
  cashierName: string;
  terminalName: string;
}): string {
  const marking = escapeXml(options.cardMarking);
  const cashier = escapeXml(options.cashierName);
  const terminal = escapeXml(options.terminalName);
  return (
    `<add_play><card_marking>${marking}</card_marking>` +
    `<play_count>${options.playCount ?? 1}</play_count>` +
    `<game_categories>${options.gameCategories}</game_categories>` +
    `<play_start>${escapeXml(options.playStart)}</play_start>` +
    `<play_end>${escapeXml(options.playEnd)}</play_end>` +
    `<cashier_name>${cashier}</cashier_name><terminal_name>${terminal}</terminal_name>` +
    `<reference_id>1</reference_id></add_play>`
  );
}
