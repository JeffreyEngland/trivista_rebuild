import { describe, expect, it } from "vitest";
import { hashPin, isNumericPin, verifyPin } from "./pins.js";

describe("PIN hashing", () => {
  it("accepts only 4-digit numeric PINs", () => {
    expect(isNumericPin("1234")).toBe(true);
    expect(isNumericPin("123")).toBe(false);
    expect(isNumericPin("12a4")).toBe(false);
  });

  it("hashes PINs and never stores the original value", async () => {
    const hash = await hashPin("2468");
    expect(hash).not.toContain("2468");
    expect(hash.startsWith("$2")).toBe(true);
    expect(await verifyPin("2468", hash)).toBe(true);
    expect(await verifyPin("0000", hash)).toBe(false);
  });
});
