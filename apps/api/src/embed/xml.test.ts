import { describe, expect, it } from "vitest";
import { buildCardDetailsQuery, buildCardHistoryQuery, buildVirtualSwipeQuery } from "./xml.js";
import { isSuccessStatus, normalizeEmbedResponse } from "./normalize.js";
import { assertMockChargesOnly, buildEmbedUrl, virtualSwipe } from "./client.js";
import { resetMockEmbedState } from "./fixtures.js";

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
});
