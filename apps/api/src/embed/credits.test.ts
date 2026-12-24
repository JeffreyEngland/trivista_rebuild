import { describe, expect, it } from "vitest";
import { creditsFromEmbedUnits, creditsToEmbedUnits } from "./credits.js";

describe("Embed credit conversion", () => {
  it("divides by 10 when sending and multiplies by 10 when reading", () => {
    expect(creditsToEmbedUnits(20)).toBe(2);
    expect(creditsFromEmbedUnits(2)).toBe(20);
    expect(creditsFromEmbedUnits(creditsToEmbedUnits(15))).toBe(15);
  });
});
