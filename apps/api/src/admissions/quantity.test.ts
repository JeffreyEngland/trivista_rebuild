import { describe, expect, it } from "vitest";
import { parseSwipeQuantity } from "./quantity.js";

describe("swipe quantity", () => {
  it("defaults a missing quantity to 1", () => {
    expect(parseSwipeQuantity(undefined)).toBe(1);
  });

  it("accepts 1 through 10", () => {
    expect(parseSwipeQuantity(1)).toBe(1);
    expect(parseSwipeQuantity("10")).toBe(10);
  });

  it("rejects more than 10 swipes", () => {
    expect(() => parseSwipeQuantity(11)).toThrow(/Maximum 10/);
  });
});
