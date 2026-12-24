import { describe, expect, it } from "vitest";
import { sanitizeCardMarking, shouldAutoCommitCard } from "./cardMarking";

describe("card marking input", () => {
  it("keeps leading zeros and never treats the value as a number", () => {
    expect(sanitizeCardMarking("00123456")).toBe("00123456");
    expect(sanitizeCardMarking("00-1234-5678")).toBe("0012345678");
  });

  it("auto-commits keyboard-wedge scans at 8 or 10 digits", () => {
    expect(shouldAutoCommitCard("00123456")).toBe(true);
    expect(shouldAutoCommitCard("0012345678")).toBe(true);
    expect(shouldAutoCommitCard("00123")).toBe(false);
  });
});
