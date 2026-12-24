import { describe, expect, it } from "vitest";
import { buildCardDetailsQuery, buildCardHistoryQuery } from "./xml.js";
import { isSuccessStatus, normalizeEmbedResponse } from "./normalize.js";
import { buildEmbedUrl } from "./client.js";

describe("read-only Embed client", () => {
  it("builds card detail and history XML only", () => {
    expect(buildCardDetailsQuery("00123456")).toContain("<card_marking>00123456</card_marking>");
    expect(buildCardHistoryQuery("00123456", 25)).toContain("<page_records>25</page_records>");
  });

  it("treats SUCCESS and success as the same result", () => {
    expect(isSuccessStatus("SUCCESS")).toBe(true);
    expect(isSuccessStatus("success")).toBe(true);
    const normalized = normalizeEmbedResponse('{"status":"success","cash":"4.00"}');
    expect(normalized.success).toBe(true);
  });

  it("refuses charge, refund, and merge operations", () => {
    expect(() => buildEmbedUrl("192.168.1.99", "virtual_swipe" as "get_card_details", "<virtual_swipe/>")).toThrow(
      /read-only/,
    );
  });
});
