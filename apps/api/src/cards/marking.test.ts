import { describe, expect, it } from "vitest";
import { isLikelyCardMarking, normalizeCardMarking } from "./marking.js";

describe("card markings", () => {
  it("keeps leading zeros as text", () => {
    expect(normalizeCardMarking("00123456")).toBe("00123456");
    expect(normalizeCardMarking("0001234567")).toBe("0001234567");
  });

  it("rejects numeric types so values cannot lose leading zeros", () => {
    expect(() => normalizeCardMarking(12345678)).toThrow(/text/);
  });

  it("recognizes 8- and 10-digit markings", () => {
    expect(isLikelyCardMarking("00123456")).toBe(true);
    expect(isLikelyCardMarking("0012345678")).toBe(true);
  });
});
