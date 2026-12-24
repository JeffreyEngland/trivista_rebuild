import { describe, expect, it } from "vitest";
import { isLikelyCardMarking, normalizeCardMarking } from "./marking.js";

describe("card markings", () => {
  it("keeps leading zeros as text", () => {
    expect(normalizeCardMarking("0511180352")).toBe("0511180352");
  });

  it("rejects numeric types so values cannot lose leading zeros", () => {
    expect(() => normalizeCardMarking(511180352)).toThrow(/text/);
  });

  it("recognizes 8- and 10-digit markings", () => {
    expect(isLikelyCardMarking("05111803")).toBe(true);
    expect(isLikelyCardMarking("0511180352")).toBe(true);
  });
});
