import { describe, expect, it } from "vitest";
import {
  formatScore,
  formatVerificationDate,
  gradeLabel,
  shortHex,
} from "./format.js";

describe("formatScore", () => {
  it("renders 1000 with the Indian thousands separator", () => {
    expect(formatScore(1000)).toBe("1,000");
  });
  it("renders smaller scores without separators", () => {
    expect(formatScore(0)).toBe("0");
    expect(formatScore(887)).toBe("887");
  });
});

describe("formatVerificationDate", () => {
  it("renders ISO UTC dates as DD MMM YYYY", () => {
    expect(formatVerificationDate("2026-06-04T14:23:00.000Z")).toBe("04 Jun 2026");
    expect(formatVerificationDate("2027-01-01T00:00:00.000Z")).toBe("01 Jan 2027");
  });
  it("returns the input on garbage", () => {
    expect(formatVerificationDate("not a date")).toBe("not a date");
  });
});

describe("gradeLabel", () => {
  it("uses heritage-certificate language, never PASS/APPROVED", () => {
    expect(gradeLabel("A")).toBe("TRUSTED");
    expect(gradeLabel("B")).toBe("VERIFIED");
    expect(gradeLabel("C")).toBe("REVIEWED");
    expect(gradeLabel("D")).toBe("FLAGGED");
    // None of these contain forbidden brand-y vocabulary.
    for (const g of ["A", "B", "C", "D"] as const) {
      const lower = gradeLabel(g).toLowerCase();
      expect(lower).not.toMatch(/pass|approved|good|bad|fail/);
    }
  });
});

describe("shortHex", () => {
  it("preserves short inputs", () => {
    expect(shortHex("0xabcd")).toBe("0xabcd");
  });
  it("ellipsizes long inputs keeping first 6 + last 4 hex chars", () => {
    const hash = "0x90f94c2380991a17b8cf354f4688f350af55f08b1de9295f131a9baad8c3345c";
    expect(shortHex(hash)).toBe("0x90f94c…345c");
  });
  it("passes through non-0x strings", () => {
    expect(shortHex("plain")).toBe("plain");
  });
});
