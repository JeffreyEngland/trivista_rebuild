import { creditsFromEmbedUnits, creditsToEmbedUnits } from "./credits.js";

/** Jeff's designated Embed test card. Mock wallet matches the live card: 125 credits. */
export const DESIGNATED_TEST_CARD = "0511180352";
export const DESIGNATED_TEST_CARD_CREDITS = 125;

type MockWallet = {
  cash: number;
  bonus: number;
  tickets: number;
  timePlay: boolean;
  ridesPrivileges: number;
  arcadePrivileges: number;
};

const wallets = new Map<string, MockWallet>();

function designatedWallet(): MockWallet {
  return {
    cash: DESIGNATED_TEST_CARD_CREDITS,
    bonus: 0,
    tickets: 0,
    timePlay: false,
    ridesPrivileges: 0,
    arcadePrivileges: 0,
  };
}

export function assertDesignatedTestCard(cardMarking: string): void {
  if (cardMarking !== DESIGNATED_TEST_CARD) {
    throw new Error("Only the designated test card 0511180352 may be used while Embed is mocked");
  }
}

export function getMockWallet(cardMarking: string): MockWallet {
  assertDesignatedTestCard(cardMarking);
  const existing = wallets.get(cardMarking);
  if (existing) return existing;
  const created = designatedWallet();
  wallets.set(cardMarking, created);
  return created;
}

export function resetMockEmbedState(): void {
  wallets.clear();
}

export function grantMockRidesPrivilege(cardMarking: string, plays: number): void {
  getMockWallet(cardMarking).ridesPrivileges = plays;
}

export function mockCardDetails(cardMarking: string) {
  const wallet = getMockWallet(cardMarking);
  const privileges = [];
  if (wallet.ridesPrivileges > 0) {
    privileges.push({
      category: "Rides",
      remaining: wallet.ridesPrivileges,
      starts: "2026-12-24 10:00",
      expires: "2027-12-24 22:00",
    });
  }
  if (wallet.arcadePrivileges > 0) {
    privileges.push({
      category: "Arcade",
      remaining: wallet.arcadePrivileges,
      starts: "2026-12-24 10:00",
      expires: "2027-12-24 22:00",
    });
  }
  return {
    status: "success",
    card_marking: cardMarking,
    cash: wallet.cash.toFixed(2),
    bonus: wallet.bonus.toFixed(2),
    tickets: String(wallet.tickets),
    time_play: wallet.timePlay ? "1" : "0",
    play_privileges: privileges,
  };
}

export function mockCardHistory(cardMarking: string, pageRecords: number) {
  assertDesignatedTestCard(cardMarking);
  const records = [
    { date: "2026-12-24 13:02", description: "Himalaya", amount: "-20 credits", card_marking: cardMarking },
    { date: "2026-12-24 12:41", description: "Skee-Ball", amount: "-5 credits", card_marking: cardMarking },
    { date: "2026-12-23 18:10", description: "Add value", amount: "+$20.00", card_marking: cardMarking },
    { date: "2026-12-23 17:55", description: "Bumper Cars", amount: "-15 credits", card_marking: cardMarking },
  ];
  return {
    status: "SUCCESS",
    card_marking: cardMarking,
    page_records: pageRecords,
    history: records.slice(0, pageRecords),
  };
}

export type MockSwipeResult = {
  result: "success" | "failed";
  fail_code: string | null;
  fail_reason: string | null;
  payment_type: "Time Play" | "Play Privilige" | "Credits" | null;
  credits_charged: number;
};

export function mockVirtualSwipe(cardMarking: string, creditsPerSwipe: number, swipes: number) {
  const wallet = getMockWallet(cardMarking);
  const preTotal = wallet.cash + wallet.bonus;
  const virtualSwipe: MockSwipeResult[] = [];

  for (let index = 0; index < swipes; index += 1) {
    if (wallet.timePlay) {
      virtualSwipe.push({
        result: "success",
        fail_code: null,
        fail_reason: null,
        payment_type: "Time Play",
        credits_charged: 0,
      });
      continue;
    }
    if (wallet.ridesPrivileges > 0) {
      wallet.ridesPrivileges -= 1;
      virtualSwipe.push({
        result: "success",
        fail_code: null,
        fail_reason: null,
        payment_type: "Play Privilige",
        credits_charged: 0,
      });
      continue;
    }
    if (wallet.cash + wallet.bonus < creditsPerSwipe) {
      virtualSwipe.push({
        result: "failed",
        fail_code: "insufficient_credits",
        fail_reason: "Insufficient Credits",
        payment_type: null,
        credits_charged: 0,
      });
      continue;
    }
    if (wallet.cash >= creditsPerSwipe) {
      wallet.cash -= creditsPerSwipe;
    } else {
      const remainder = creditsPerSwipe - wallet.cash;
      wallet.cash = 0;
      wallet.bonus -= remainder;
    }
    virtualSwipe.push({
      result: "success",
      fail_code: null,
      fail_reason: null,
      payment_type: "Credits",
      credits_charged: creditsPerSwipe,
    });
  }

  const total = wallet.cash + wallet.bonus;
  return {
    status: virtualSwipe.every((swipe) => swipe.result === "success") ? "success" : "failed",
    card_marking: cardMarking,
    currentBalance: {
      cash_balance: wallet.cash.toFixed(2),
      bonus_balance: wallet.bonus.toFixed(2),
      total_balance: total.toFixed(2),
      activeTimePlay: wallet.timePlay ? "success" : "",
    },
    preBalance: {
      total_balance: preTotal.toFixed(2),
    },
    virtualSwipe,
  };
}

function refundXml(cardMarking: string, result: "success" | "failed", failReason = ""): string {
  const wallet = getMockWallet(cardMarking);
  return (
    `<adjust><result>${result}</result><fail_reason>${failReason}</fail_reason>` +
    `<card_marking>${cardMarking}</card_marking>` +
    `<cash_balance>${creditsToEmbedUnits(wallet.cash).toFixed(2)}</cash_balance>` +
    `<bonus_balance>${creditsToEmbedUnits(wallet.bonus).toFixed(2)}</bonus_balance>` +
    `<etickets>${wallet.tickets}</etickets><timeplay>${wallet.timePlay ? "success" : ""}</timeplay></adjust>`
  );
}

export function mockAdjustCredits(cardMarking: string, displayCredits: number, displayBonus = 0, tickets = 0): string {
  const wallet = getMockWallet(cardMarking);
  wallet.cash += displayCredits;
  wallet.bonus += displayBonus;
  wallet.tickets += tickets;
  if (wallet.cash < 0) wallet.cash = 0;
  if (wallet.bonus < 0) wallet.bonus = 0;
  if (wallet.tickets < 0) wallet.tickets = 0;
  return refundXml(cardMarking, "success");
}

export function mockAddPlay(cardMarking: string, plays = 1): string {
  const wallet = getMockWallet(cardMarking);
  wallet.ridesPrivileges += plays;
  return (
    `<add_play><result>success</result><fail_reason></fail_reason>` +
    `<card_marking>${cardMarking}</card_marking>` +
    `<cash_balance>${creditsToEmbedUnits(wallet.cash).toFixed(2)}</cash_balance>` +
    `<bonus_balance>${creditsToEmbedUnits(wallet.bonus).toFixed(2)}</bonus_balance>` +
    `<etickets>${wallet.tickets}</etickets></add_play>`
  );
}

export function mockMergeCards(sourceCard: string, destinationCard: string) {
  const source = getMockWallet(sourceCard);
  const destination = getMockWallet(destinationCard);
  const transferredCash = source.cash;
  const transferredBonus = source.bonus;
  const transferredTickets = source.tickets;
  destination.cash += transferredCash;
  destination.bonus += transferredBonus;
  destination.tickets += transferredTickets;
  source.cash = 0;
  source.bonus = 0;
  source.tickets = 0;
  return {
    status: "success",
    success: true,
    currentBalance: {
      success: "success",
      card_marking: destinationCard,
      cash_balance: destination.cash.toFixed(2),
      bonus_balance: destination.bonus.toFixed(2),
      total_balance: (destination.cash + destination.bonus).toFixed(2),
      etickets: String(destination.tickets),
    },
    transferred: {
      cash: transferredCash,
      bonus: transferredBonus,
      tickets: transferredTickets,
    },
  };
}

export function displayCreditsFromRefundXml(embedUnits: unknown): number {
  return creditsFromEmbedUnits(Number(embedUnits ?? 0));
}
