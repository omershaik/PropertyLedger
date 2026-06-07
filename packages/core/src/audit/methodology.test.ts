import { describe, expect, it } from "vitest";
import {
  CHECK_ID_PREFIX,
  InvalidMethodologyError,
  METHODOLOGY_V1_0,
  V1_CATEGORIES,
  validateMethodology,
  type Methodology,
} from "./index.js";

describe("METHODOLOGY_V1_0", () => {
  it("declares version v1.0", () => {
    expect(METHODOLOGY_V1_0.version).toBe("v1.0");
  });

  it("category weights sum to 10000 bp (100%)", () => {
    const sum = METHODOLOGY_V1_0.categories.reduce((s, c) => s + c.weightBp, 0);
    expect(sum).toBe(10_000);
  });

  it("declares the six expected categories in CLAUDE.md order", () => {
    expect(METHODOLOGY_V1_0.categories.map((c) => c.id)).toEqual([
      "title",
      "encumbrance",
      "rera",
      "land-use",
      "promoter",
      "physical",
    ]);
  });

  it("matches CLAUDE.md weight bands", () => {
    const byId = new Map(METHODOLOGY_V1_0.categories.map((c) => [c.id, c.weightBp]));
    expect(byId.get("title")).toBe(3000);
    expect(byId.get("encumbrance")).toBe(2500);
    expect(byId.get("rera")).toBe(2000);
    expect(byId.get("land-use")).toBe(1200);
    expect(byId.get("promoter")).toBe(800);
    expect(byId.get("physical")).toBe(500);
  });

  it("every check has a unique, well-formed id", () => {
    const ids = new Set<string>();
    for (const c of METHODOLOGY_V1_0.checks) {
      expect(c.id).toMatch(/^[A-Z]-\d{3}$/);
      expect(ids.has(c.id)).toBe(false);
      ids.add(c.id);
    }
  });

  it("every check id prefix matches its category", () => {
    for (const c of METHODOLOGY_V1_0.checks) {
      expect(c.id.startsWith(`${CHECK_ID_PREFIX[c.category]}-`)).toBe(true);
    }
  });

  it("every category has at least one check", () => {
    for (const cat of METHODOLOGY_V1_0.categories) {
      const count = METHODOLOGY_V1_0.checks.filter((c) => c.category === cat.id).length;
      expect(count).toBeGreaterThan(0);
    }
  });

  it("every check is currently marked exampleOnly", () => {
    // This test serves as a TRIPWIRE: when the production 47-check catalog
    // lands, this assertion will (correctly) flip and the test will be
    // updated to assert the inverse.
    for (const c of METHODOLOGY_V1_0.checks) {
      expect(c.exampleOnly).toBe(true);
    }
  });
});

describe("validateMethodology — failure modes", () => {
  function base(): Methodology {
    return {
      version: "test",
      categories: V1_CATEGORIES.map((c) => ({ ...c })),
      checks: [
        { id: "T-001", category: "title", weight: 1, question: "x" },
        { id: "E-001", category: "encumbrance", weight: 1, question: "x" },
        { id: "R-001", category: "rera", weight: 1, question: "x" },
        { id: "L-001", category: "land-use", weight: 1, question: "x" },
        { id: "P-001", category: "promoter", weight: 1, question: "x" },
        { id: "V-001", category: "physical", weight: 1, question: "x" },
      ],
    };
  }

  it("rejects category weights summing to less than 10000", () => {
    const m = base();
    m.categories = m.categories.map((c, i) => (i === 0 ? { ...c, weightBp: 1 } : c));
    expect(() => validateMethodology(m)).toThrow(InvalidMethodologyError);
    expect(() => validateMethodology(m)).toThrow(/sum to 10000/);
  });

  it("rejects category weights summing to more than 10000", () => {
    const m = base();
    m.categories = [...m.categories, { id: "title", name: "extra", weightBp: 5 }];
    expect(() => validateMethodology(m)).toThrow(InvalidMethodologyError);
  });

  it("rejects duplicate category ids", () => {
    const m = base();
    m.categories = [
      ...m.categories,
      { id: "title", name: "title duplicate", weightBp: 0 },
    ];
    expect(() => validateMethodology(m)).toThrow(/duplicate category/);
  });

  it("rejects non-positive category weights", () => {
    const m = base();
    m.categories = m.categories.map((c, i) => (i === 0 ? { ...c, weightBp: 0 } : c));
    expect(() => validateMethodology(m)).toThrow(/positive integer/);
  });

  it("rejects non-integer category weights", () => {
    const m = base();
    m.categories = m.categories.map((c, i) => (i === 0 ? { ...c, weightBp: 3000.5 } : c));
    expect(() => validateMethodology(m)).toThrow(/positive integer/);
  });

  it("rejects malformed check ids", () => {
    const m = base();
    m.checks = [...m.checks, { id: "bad-id", category: "title", weight: 1, question: "x" }];
    expect(() => validateMethodology(m)).toThrow(/must match/);
  });

  it("rejects duplicate check ids", () => {
    const m = base();
    m.checks = [...m.checks, { id: "T-001", category: "title", weight: 1, question: "x" }];
    expect(() => validateMethodology(m)).toThrow(/duplicate check id/);
  });

  it("rejects checks whose prefix does not match category", () => {
    const m = base();
    m.checks = [...m.checks, { id: "T-002", category: "encumbrance", weight: 1, question: "x" }];
    expect(() => validateMethodology(m)).toThrow(/prefix .* does not match/);
  });

  it("rejects checks referencing unknown categories", () => {
    const m = base();
    // Deliberately construct an invalid check via `unknown` cast — the
    // validator must catch what the type system would normally prevent.
    const badCheck = {
      id: "X-001",
      category: "no-such-category",
      weight: 1,
      question: "x",
    } as unknown as Methodology["checks"][number];
    m.checks = [...m.checks, badCheck];
    expect(() => validateMethodology(m)).toThrow(/unknown category/);
  });

  it("rejects non-positive check weights", () => {
    const m = base();
    m.checks = m.checks.map((c, i) => (i === 0 ? { ...c, weight: 0 } : c));
    expect(() => validateMethodology(m)).toThrow(/positive integer/);
  });

  it("rejects categories with no checks", () => {
    const m = base();
    m.checks = m.checks.filter((c) => c.category !== "physical");
    expect(() => validateMethodology(m)).toThrow(/category "physical" has no checks/);
  });
});
