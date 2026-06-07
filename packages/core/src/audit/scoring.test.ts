import { describe, expect, it } from "vitest";
import {
  computeTrustScore,
  deriveGrade,
  InvalidCheckResultsError,
  METHODOLOGY_V1_0,
  type CheckResult,
  type CheckResultStatus,
  type Methodology,
} from "./index.js";
import { V1_CATEGORIES } from "./methodology.js";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build a result set where every check on the given methodology has the same
 * status. Convenient for all-pass / all-fail / all-na sweeps.
 */
function uniformResults(m: Methodology, status: CheckResultStatus): CheckResult[] {
  return m.checks.map((c) => ({ checkId: c.id, result: status }));
}

/** Build a clean test methodology with deterministic, non-example checks. */
function buildTestMethodology(): Methodology {
  return {
    version: "test-v1",
    categories: V1_CATEGORIES.map((c) => ({ ...c })),
    checks: [
      { id: "T-001", category: "title", weight: 1, question: "title-1" },
      { id: "T-002", category: "title", weight: 1, question: "title-2" },
      { id: "E-001", category: "encumbrance", weight: 1, question: "enc-1" },
      { id: "R-001", category: "rera", weight: 1, question: "rera-1" },
      { id: "L-001", category: "land-use", weight: 1, question: "land-1" },
      { id: "P-001", category: "promoter", weight: 1, question: "prom-1" },
      { id: "V-001", category: "physical", weight: 1, question: "phys-1" },
    ],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// deriveGrade
// ─────────────────────────────────────────────────────────────────────────────

describe("deriveGrade", () => {
  it.each<[number, string]>([
    [1000, "A"],
    [851, "A"],
    [850, "A"],
    [849, "B"],
    [700, "B"],
    [699, "C"],
    [500, "C"],
    [499, "D"],
    [0, "D"],
  ])("score %i → grade %s", (score, grade) => {
    expect(deriveGrade(score)).toBe(grade);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// computeTrustScore — happy paths
// ─────────────────────────────────────────────────────────────────────────────

describe("computeTrustScore — extremes", () => {
  const m = buildTestMethodology();

  it("all-pass returns 1000 / Grade A", () => {
    const out = computeTrustScore(m, uniformResults(m, "pass"));
    expect(out.score).toBe(1000);
    expect(out.grade).toBe("A");
  });

  it("all-fail returns 0 / Grade D", () => {
    const out = computeTrustScore(m, uniformResults(m, "fail"));
    expect(out.score).toBe(0);
    expect(out.grade).toBe("D");
  });

  it("all-partial returns 500 / Grade C", () => {
    // Each category contributes half its weight, so total = 5000 bp = 500 pts.
    const out = computeTrustScore(m, uniformResults(m, "partial"));
    expect(out.score).toBe(500);
    expect(out.grade).toBe("C");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Category contribution — verifies weights are honoured
// ─────────────────────────────────────────────────────────────────────────────

describe("computeTrustScore — per-category weighting", () => {
  const m = buildTestMethodology();

  it("failing only the title category drops score by exactly 300", () => {
    const results: CheckResult[] = m.checks.map((c) => ({
      checkId: c.id,
      result: c.category === "title" ? "fail" : "pass",
    }));
    const out = computeTrustScore(m, results);
    expect(out.score).toBe(700); // 1000 - 300 (title category weight)
    expect(out.grade).toBe("B");
  });

  it("failing only the physical category drops score by exactly 50", () => {
    const results: CheckResult[] = m.checks.map((c) => ({
      checkId: c.id,
      result: c.category === "physical" ? "fail" : "pass",
    }));
    const out = computeTrustScore(m, results);
    expect(out.score).toBe(950); // 1000 - 50 (physical category weight)
    expect(out.grade).toBe("A");
  });

  it("failing title + encumbrance + rera drops score by 750", () => {
    const failed = new Set(["title", "encumbrance", "rera"]);
    const results: CheckResult[] = m.checks.map((c) => ({
      checkId: c.id,
      result: failed.has(c.category) ? "fail" : "pass",
    }));
    const out = computeTrustScore(m, results);
    expect(out.score).toBe(250); // 1000 - 300 - 250 - 200 = 250
    expect(out.grade).toBe("D");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// NA handling
// ─────────────────────────────────────────────────────────────────────────────

describe("computeTrustScore — NA handling", () => {
  it("NA on one of two checks in a category gives full category weight to the other", () => {
    const m: Methodology = buildTestMethodology();
    // T-001 NA, T-002 pass — title category should still earn full 300 pts.
    const results: CheckResult[] = m.checks.map((c) => {
      if (c.id === "T-001") return { checkId: c.id, result: "na" };
      return { checkId: c.id, result: "pass" };
    });
    const out = computeTrustScore(m, results);
    expect(out.score).toBe(1000);

    const naEntry = out.checkBreakdown.find((b) => b.checkId === "T-001");
    expect(naEntry).toMatchObject({
      result: "na",
      pointsContributed: 0,
      pointsAvailable: 0,
    });
    const passedEntry = out.checkBreakdown.find((b) => b.checkId === "T-002");
    expect(passedEntry?.pointsAvailable).toBe(300);
    expect(passedEntry?.pointsContributed).toBe(300);
  });

  it("throws when every check in a category is NA", () => {
    const m: Methodology = buildTestMethodology();
    const results: CheckResult[] = m.checks.map((c) => ({
      checkId: c.id,
      result: c.category === "rera" ? "na" : "pass",
    }));
    expect(() => computeTrustScore(m, results)).toThrow(InvalidCheckResultsError);
    expect(() => computeTrustScore(m, results)).toThrow(/category "rera"/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────────────────────────────────────

describe("computeTrustScore — input validation", () => {
  const m = buildTestMethodology();

  it("rejects results referencing unknown check ids", () => {
    const results: CheckResult[] = [
      ...uniformResults(m, "pass"),
      { checkId: "Z-999", result: "pass" },
    ];
    expect(() => computeTrustScore(m, results)).toThrow(/unknown check id/);
  });

  it("rejects duplicate results for the same check", () => {
    const results: CheckResult[] = [
      ...uniformResults(m, "pass"),
      { checkId: "T-001", result: "fail" },
    ];
    expect(() => computeTrustScore(m, results)).toThrow(/duplicate result/);
  });

  it("rejects when a methodology check has no result", () => {
    const results: CheckResult[] = uniformResults(m, "pass").filter((r) => r.checkId !== "V-001");
    expect(() => computeTrustScore(m, results)).toThrow(/missing result for check "V-001"/);
  });

  it("refuses to score against an example-only methodology by default", () => {
    expect(() => computeTrustScore(METHODOLOGY_V1_0, uniformResults(METHODOLOGY_V1_0, "pass"))).toThrow(
      /example-only checks/,
    );
  });

  it("scores against an example-only methodology when allowExampleChecks is true", () => {
    const out = computeTrustScore(METHODOLOGY_V1_0, uniformResults(METHODOLOGY_V1_0, "pass"), {
      allowExampleChecks: true,
    });
    expect(out.score).toBe(1000);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Determinism and explainability
// ─────────────────────────────────────────────────────────────────────────────

describe("computeTrustScore — determinism + explainability", () => {
  const m = buildTestMethodology();

  it("produces identical output on repeated calls with the same input", () => {
    // Mix a few result types and shuffle the input ordering.
    const baseResults: CheckResult[] = m.checks.map((c, i) => ({
      checkId: c.id,
      result: ["pass", "fail", "partial", "pass"][i % 4] as CheckResultStatus,
    }));
    const shuffled = [...baseResults].reverse();
    const a = computeTrustScore(m, baseResults);
    const b = computeTrustScore(m, shuffled);
    expect(a).toEqual(b);
  });

  it("breakdown is sorted by checkId for stable output", () => {
    const out = computeTrustScore(m, uniformResults(m, "pass"));
    const ids = out.checkBreakdown.map((b) => b.checkId);
    const sorted = [...ids].sort();
    expect(ids).toEqual(sorted);
  });

  it("category breakdown sums to the final score (modulo rounding)", () => {
    const results: CheckResult[] = m.checks.map((c, i) => ({
      checkId: c.id,
      result: ["pass", "partial", "fail"][i % 3] as CheckResultStatus,
    }));
    const out = computeTrustScore(m, results);
    const sum = out.categoryBreakdown.reduce((s, c) => s + c.pointsContributed, 0);
    expect(Math.abs(out.score - sum)).toBeLessThanOrEqual(1);
  });

  it("records the methodology version on output", () => {
    const out = computeTrustScore(m, uniformResults(m, "pass"));
    expect(out.methodologyVersion).toBe("test-v1");
  });

  it("every check on the methodology appears exactly once in the breakdown", () => {
    const out = computeTrustScore(m, uniformResults(m, "pass"));
    expect(out.checkBreakdown.map((b) => b.checkId).sort()).toEqual(
      m.checks.map((c) => c.id).sort(),
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Weighted within-category checks (different per-check weights)
// ─────────────────────────────────────────────────────────────────────────────

describe("computeTrustScore — per-check weights within a category", () => {
  const m: Methodology = {
    version: "weighted-test",
    categories: V1_CATEGORIES.map((c) => ({ ...c })),
    checks: [
      // Title: T-001 weight 3, T-002 weight 1 → T-001 worth 75% of the title pool.
      { id: "T-001", category: "title", weight: 3, question: "weighted-1" },
      { id: "T-002", category: "title", weight: 1, question: "weighted-2" },
      { id: "E-001", category: "encumbrance", weight: 1, question: "x" },
      { id: "R-001", category: "rera", weight: 1, question: "x" },
      { id: "L-001", category: "land-use", weight: 1, question: "x" },
      { id: "P-001", category: "promoter", weight: 1, question: "x" },
      { id: "V-001", category: "physical", weight: 1, question: "x" },
    ],
  };

  it("title pool 300 splits 225/75 by weight 3:1", () => {
    const out = computeTrustScore(m, uniformResults(m, "pass"));
    const t1 = out.checkBreakdown.find((b) => b.checkId === "T-001");
    const t2 = out.checkBreakdown.find((b) => b.checkId === "T-002");
    expect(t1?.pointsAvailable).toBe(225);
    expect(t2?.pointsAvailable).toBe(75);
  });

  it("failing the heavier check costs 225 from title", () => {
    const results: CheckResult[] = uniformResults(m, "pass").map((r) =>
      r.checkId === "T-001" ? { ...r, result: "fail" } : r,
    );
    const out = computeTrustScore(m, results);
    expect(out.score).toBe(775); // 1000 - 225
  });
});
