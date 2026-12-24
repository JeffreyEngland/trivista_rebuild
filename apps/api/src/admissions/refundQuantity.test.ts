import { describe, expect, it } from "vitest";
import { parseRideRefundQuantity, requireRefundReason } from "./refundQuantity.js";

describe("ride refund quantity", () => {
  it("caps a batch at 4", () => {
    expect(parseRideRefundQuantity(4)).toBe(4);
    expect(() => parseRideRefundQuantity(5)).toThrow(/cannot refund that many/);
  });

  it("requires an arcade refund reason", () => {
    expect(requireRefundReason("game error")).toBe("game error");
    expect(() => requireRefundReason("no")).toThrow(/reason must be entered/);
  });
});
