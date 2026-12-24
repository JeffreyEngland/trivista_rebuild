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

export function getMockWallet(cardMarking: string): MockWallet {
  const existing = wallets.get(cardMarking);
  if (existing) return existing;
  const created =
    cardMarking === DESIGNATED_TEST_CARD
      ? designatedWallet()
      : {
          cash: 0,
          bonus: 0,
          tickets: 0,
          timePlay: false,
          ridesPrivileges: 0,
          arcadePrivileges: 0,
        };
  wallets.set(cardMarking, created);
  return created;
}

export function resetMockEmbedState(): void {
  wallets.clear();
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
