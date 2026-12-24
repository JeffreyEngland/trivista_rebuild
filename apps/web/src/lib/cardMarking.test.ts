import { describe, expect, it } from "vitest";
import { sanitizeCardMarking, shouldAutoCommitCard } from "./cardMarking";

describe("card marking input", () => {
  it("keeps leading zeros and never treats the value as a number", () => {
    expect(sanitizeCardMarking("0511180352")).toBe("0511180352");
    expect(sanitizeCardMarking("0511-1803-52")).toBe("0511180352");
  });

  it("auto-commits keyboard-wedge scans at 8 or 10 digits", () => {
    expect(shouldAutoCommitCard("05111803")).toBe(true);
    expect(shouldAutoCommitCard("0511180352")).toBe(true);
    expect(shouldAutoCommitCard("05111")).toBe(false);
  });
});
