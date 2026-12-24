import { describe, expect, it } from "vitest";
import { buildAddPlayQuery, buildAdjustQuery, buildCardDetailsQuery, buildCardHistoryQuery, buildVirtualSwipeQuery } from "./xml.js";
import { isSuccessStatus, normalizeEmbedResponse } from "./normalize.js";
import { assertMockChargesOnly, buildEmbedUrl, mergeCards, refundAddPlay, refundAdjust, virtualSwipe } from "./client.js";
import { grantMockRidesPrivilege, resetMockEmbedState } from "./fixtures.js";
import { creditsToEmbedUnits } from "./credits.js";

describe("Embed client", () => {
  it("builds card detail, history, and virtual swipe XML", () => {
    expect(buildCardDetailsQuery("0511180352")).toContain("<card_marking>0511180352</card_marking>");
    expect(buildCardHistoryQuery("0511180352", 25)).toContain("<page_records>25</page_records>");
    expect(buildVirtualSwipeQuery("0511180352", "101")).toBe(
      "<virtual_swipe><card_marking>0511180352</card_marking><game_id>101</game_id></virtual_swipe>",
    );
  });

  it("treats SUCCESS and success as the same result", () => {
    expect(isSuccessStatus("SUCCESS")).toBe(true);
    expect(isSuccessStatus("success")).toBe(true);
    const normalized = normalizeEmbedResponse('{"status":"success","cash":"4.00"}');
    expect(normalized.success).toBe(true);
  });

  it("refuses a live Embed URL for charge, refund, and merge operations", () => {
    expect(() => buildEmbedUrl("192.168.1.99", "virtual_swipe" as "get_card_details", "<virtual_swipe/>")).toThrow(
      /read-only/,
    );
  });

  it("charges only through the mock and never requires a live Embed host", async () => {
    resetMockEmbedState();
    const charged = await virtualSwipe("192.168.1.99", "0511180352", "101", 1, 20);
    expect(charged.mocked).toBe(true);
    expect(charged.gameId).toBe("101");
    expect(charged.raw.card_marking).toBe("0511180352");
    expect(charged.raw.virtualSwipe[0]?.result).toBe("success");
    expect(charged.raw.virtualSwipe[0]?.payment_type).toBe("Credits");
    expect(charged.raw.currentBalance.cash_balance).toBe("105.00");
    expect(() => assertMockChargesOnly(false)).toThrow(/EMBED_MOCK=true/);
  });

  it("builds adjust and add_play XML with Embed credit units", () => {
    expect(creditsToEmbedUnits(20)).toBe(2);
    expect(
      buildAdjustQuery({
        cardMarking: "0511180352",
        cashAdj: 2,
        cashierName: "Alex Rivera",
        terminalName: "Himalaya",
      }),
    ).toContain("<card_marking>0511180352</card_marking>");
    expect(
      buildAddPlayQuery({
        cardMarking: "0511180352",
        gameCategories: 32,
        playStart: "2026-12-24 10:00:00",
        playEnd: "2031-12-24 10:00:00",
        cashierName: "Alex Rivera",
        terminalName: "Himalaya",
      }),
    ).toContain("<play_count>1</play_count>");
  });

  it("refunds and merges only through the mock", async () => {
    resetMockEmbedState();
    const charged = await virtualSwipe("192.168.1.99", "0511180352", "101", 1, 20);
    expect(charged.raw.currentBalance.cash_balance).toBe("105.00");
    const refunded = await refundAdjust({
      embedIp: "192.168.1.99",
      cardMarking: "0511180352",
      displayCredits: 20,
      cashierName: "Alex Rivera",
      terminalName: "Himalaya",
    });
    expect(refunded.mocked).toBe(true);
    expect(refunded.success).toBe(true);
    expect(refunded.cash).toBe(125);

    grantMockRidesPrivilege("0511180352", 0);
    const play = await refundAddPlay({
      embedIp: "192.168.1.99",
      cardMarking: "0511180352",
      cashierName: "Alex Rivera",
      terminalName: "Himalaya",
    });
    expect(play.command).toBe("add_play");
    expect(play.success).toBe(true);

    const merged = await mergeCards({
      embedIp: "192.168.1.99",
      sourceCard: "0511180352",
      destinationCard: "0511180353",
      cashierName: "Alex Rivera",
      terminalName: "101",
    });
    expect(merged.mocked).toBe(true);
    expect(merged.destinationCard).toBe("0511180353");
    expect(merged.xmlQuery).toContain("<cardMarking2>0511180353</cardMarking2>");
    expect(() => buildEmbedUrl("192.168.1.99", "refund" as "get_card_details", "<adjust/>")).toThrow(/read-only/);
  });
});
