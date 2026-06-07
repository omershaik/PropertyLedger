import {
  CHECK_ID_PREFIX,
  type CheckCategory,
  type CheckSpec,
  InvalidMethodologyError,
  type Methodology,
  type MethodologyCategory,
} from "./types.js";

/**
 * Methodology v1.0.
 *
 * Per CLAUDE.md, the v1.0 methodology spans 47 checks across six categories
 * with the category weights below. The full check catalog must come from
 * panel counsel and the founder — what's defined here is a small set of
 * **example-only** checks, marked with `exampleOnly: true`, sufficient to
 * exercise the scoring engine and prove the shape of the framework. The
 * production catalog replaces these.
 *
 * Category weights are expressed in basis points (bp). 1 bp = 0.01 %.
 * Total across all six categories must sum to exactly 10,000.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Categories (production weights — these are real, not placeholders)
// ─────────────────────────────────────────────────────────────────────────────

export const V1_CATEGORIES: ReadonlyArray<MethodologyCategory> = [
  { id: "title", name: "Title chain integrity", weightBp: 3000 },
  { id: "encumbrance", name: "Encumbrance & litigation", weightBp: 2500 },
  { id: "rera", name: "RERA & approvals", weightBp: 2000 },
  { id: "land-use", name: "Land use & zoning", weightBp: 1200 },
  { id: "promoter", name: "Promoter & developer", weightBp: 800 },
  { id: "physical", name: "Physical verification", weightBp: 500 },
];

// ─────────────────────────────────────────────────────────────────────────────
// Example-only checks (placeholders — production catalog replaces these)
// ─────────────────────────────────────────────────────────────────────────────

const EXAMPLE_CHECKS: ReadonlyArray<CheckSpec> = [
  // Title — illustrative
  {
    id: "T-001",
    category: "title",
    weight: 1,
    question: "EXAMPLE: Mother deed is present and the chain of title is unbroken for 30+ years.",
    exampleOnly: true,
  },
  {
    id: "T-002",
    category: "title",
    weight: 1,
    question: "EXAMPLE: Most recent sale deed is registered, stamped, and free of erasures.",
    exampleOnly: true,
  },
  // Encumbrance + litigation
  {
    id: "E-001",
    category: "encumbrance",
    weight: 1,
    question: "EXAMPLE: Current encumbrance certificate shows no active mortgages or charges.",
    exampleOnly: true,
  },
  {
    id: "E-002",
    category: "encumbrance",
    weight: 1,
    question:
      "EXAMPLE: No civil suits, writ petitions, or NCLT proceedings are pending against this property or its owners.",
    exampleOnly: true,
  },
  // RERA + approvals
  {
    id: "R-001",
    category: "rera",
    weight: 1,
    question:
      "EXAMPLE: Project is registered with K-RERA and the registration is currently active.",
    exampleOnly: true,
  },
  // Land use
  {
    id: "L-001",
    category: "land-use",
    weight: 1,
    question:
      "EXAMPLE: Land-use conversion certificate (CDP/RMP) matches the declared project type.",
    exampleOnly: true,
  },
  // Promoter
  {
    id: "P-001",
    category: "promoter",
    weight: 1,
    question:
      "EXAMPLE: Promoter does not appear on the RERA caution list, IBBI defaulter list, or MCA disqualified directors list.",
    exampleOnly: true,
  },
  // Physical
  {
    id: "V-001",
    category: "physical",
    weight: 1,
    question:
      "EXAMPLE: Site visit confirms physical signage, project boundaries, and on-ground works match what is declared.",
    exampleOnly: true,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────────────────────────────────────

const TOTAL_WEIGHT_BP = 10_000;
const CHECK_ID_RE = /^[A-Z]-\d{3}$/;

/**
 * Validate a methodology and return it, or throw `InvalidMethodologyError`.
 *
 * Invariants enforced:
 *   - Every category id is unique.
 *   - Category weight basis points sum to exactly 10,000.
 *   - Every check id matches `^[A-Z]-\d{3}$` and is unique within the methodology.
 *   - Every check id's prefix matches its declared category (e.g., T-001 must
 *     be in `title`).
 *   - Every check belongs to a category defined on the methodology.
 *   - Every category contains at least one check.
 *   - Every check weight is a positive integer.
 */
export function validateMethodology(m: Methodology): Methodology {
  const categoryIds = new Set<CheckCategory>();
  let weightSum = 0;
  for (const c of m.categories) {
    if (categoryIds.has(c.id)) {
      throw new InvalidMethodologyError(m.version, `duplicate category "${c.id}"`);
    }
    categoryIds.add(c.id);
    if (!Number.isInteger(c.weightBp) || c.weightBp <= 0) {
      throw new InvalidMethodologyError(
        m.version,
        `category "${c.id}" weightBp must be a positive integer (got ${String(c.weightBp)})`,
      );
    }
    weightSum += c.weightBp;
  }
  if (weightSum !== TOTAL_WEIGHT_BP) {
    throw new InvalidMethodologyError(
      m.version,
      `category weights must sum to ${String(TOTAL_WEIGHT_BP)} bp (100%), got ${String(weightSum)}`,
    );
  }

  const checkIds = new Set<string>();
  const checksPerCategory = new Map<CheckCategory, number>();
  for (const c of m.categories) {
    checksPerCategory.set(c.id, 0);
  }
  for (const check of m.checks) {
    if (!CHECK_ID_RE.test(check.id)) {
      throw new InvalidMethodologyError(
        m.version,
        `check id "${check.id}" must match /^[A-Z]-\\d{3}$/ (e.g. "T-001")`,
      );
    }
    if (checkIds.has(check.id)) {
      throw new InvalidMethodologyError(m.version, `duplicate check id "${check.id}"`);
    }
    checkIds.add(check.id);
    if (!categoryIds.has(check.category)) {
      throw new InvalidMethodologyError(
        m.version,
        `check "${check.id}" references unknown category "${check.category}"`,
      );
    }
    const expectedPrefix = CHECK_ID_PREFIX[check.category];
    const actualPrefix = check.id.slice(0, 1);
    if (expectedPrefix !== actualPrefix) {
      throw new InvalidMethodologyError(
        m.version,
        `check "${check.id}" prefix "${actualPrefix}" does not match category "${check.category}" (expected "${expectedPrefix}")`,
      );
    }
    if (!Number.isInteger(check.weight) || check.weight <= 0) {
      throw new InvalidMethodologyError(
        m.version,
        `check "${check.id}" weight must be a positive integer (got ${String(check.weight)})`,
      );
    }
    const current = checksPerCategory.get(check.category) ?? 0;
    checksPerCategory.set(check.category, current + 1);
  }
  for (const [cat, count] of checksPerCategory) {
    if (count === 0) {
      throw new InvalidMethodologyError(m.version, `category "${cat}" has no checks`);
    }
  }
  return m;
}

// ─────────────────────────────────────────────────────────────────────────────
// Methodology object — assembled and validated at module load
// ─────────────────────────────────────────────────────────────────────────────

export const METHODOLOGY_V1_0: Methodology = validateMethodology({
  version: "v1.0",
  categories: V1_CATEGORIES,
  checks: EXAMPLE_CHECKS,
});
