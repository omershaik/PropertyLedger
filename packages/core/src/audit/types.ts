/**
 * Audit framework types.
 *
 * The framework is the contract that produces a Trust Score from a set of
 * check results. Three rules govern everything in this module:
 *
 *   1. **Pure.** No I/O, no clocks, no randomness. Same inputs always produce
 *      the same outputs. CI fails if a golden test changes unexpectedly.
 *   2. **Explainable.** Every score returned carries the per-check and
 *      per-category breakdown that produced it. Nothing is computed and
 *      thrown away.
 *   3. **Versioned.** Every Trust Score records the methodology version that
 *      produced it. Methodologies are immutable once published; scoring
 *      changes require a new version (CLAUDE.md, Architectural Principle 5).
 */

// ─────────────────────────────────────────────────────────────────────────────
// Categories
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Top-level audit categories per CLAUDE.md.
 *
 * Each category has a stable string id used both at the type level and as a
 * prefix on individual check ids (e.g., "T-001" for title checks).
 */
export type CheckCategory =
  | "title"
  | "encumbrance"
  | "rera"
  | "land-use"
  | "promoter"
  | "physical";

/** Map from category id to the prefix used on check ids in that category. */
export const CHECK_ID_PREFIX: Readonly<Record<CheckCategory, string>> = {
  title: "T",
  encumbrance: "E",
  rera: "R",
  "land-use": "L",
  promoter: "P",
  physical: "V",
};

// ─────────────────────────────────────────────────────────────────────────────
// Checks
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Stable identifier for a single check, e.g. "T-001", "R-003", "V-002".
 *
 * Format is enforced at methodology load time, not in the type system, so
 * downstream code can pass `CheckId` values around without parsing them.
 */
export type CheckId = string;

/** Possible outcomes when a check is evaluated. */
export type CheckResultStatus = "pass" | "fail" | "partial" | "na";

/**
 * Definition of a single audit check inside a methodology.
 *
 * `weight` is a positive integer expressing the check's importance *within*
 * its category. The category's overall contribution to the Trust Score is
 * separately defined on the methodology. Weights are normalised within the
 * category at score time, so the absolute number doesn't matter — only the
 * ratio between checks in the same category.
 */
export interface CheckSpec {
  id: CheckId;
  category: CheckCategory;
  /** Positive integer. Relative within category. */
  weight: number;
  /** Human-readable check question. Surfaced in audit reports. */
  question: string;
  /**
   * `true` for checks defined as illustrative placeholders. The production
   * 47-check catalog must replace these. We refuse to compute scores when
   * any example-only check is in the active result set unless an explicit
   * override is passed (see `computeTrustScore` options).
   */
  exampleOnly?: boolean;
}

/**
 * One submitted check result, produced by the audit pipeline before scoring.
 *
 * `evidenceUris` are URIs to the source documents that justify the result —
 * persisted alongside the audit in `audit_check_results.evidence_uris`.
 */
export interface CheckResult {
  checkId: CheckId;
  result: CheckResultStatus;
  evidenceUris?: ReadonlyArray<string>;
  notes?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Methodology
// ─────────────────────────────────────────────────────────────────────────────

/**
 * One category entry on a methodology — name, id, and the basis-points share
 * of the final 0–1000 score that this category contributes.
 *
 * Using basis points (1 bp = 0.01%) keeps every weight as an integer and
 * avoids floating-point surprises in the score computation. Total across all
 * categories must equal 10,000 (= 100%).
 */
export interface MethodologyCategory {
  id: CheckCategory;
  name: string;
  /** Basis points. Sum across the methodology must be exactly 10,000. */
  weightBp: number;
}

/**
 * A complete, immutable methodology. Once published, never edited — corrections
 * are issued as a new version. The methodology document at
 * `propertyledger.in/methodology/<version>` mirrors what's encoded here.
 */
export interface Methodology {
  /** Semantic version, e.g. "v1.0". Used as the identifier in stored audits. */
  version: string;
  /** Categories with their basis-point weights. Order is stable. */
  categories: ReadonlyArray<MethodologyCategory>;
  /** All checks in the methodology. Order is stable. */
  checks: ReadonlyArray<CheckSpec>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Score output
// ─────────────────────────────────────────────────────────────────────────────

/** Letter grades, derived from score band. */
export type TrustScoreGrade = "A" | "B" | "C" | "D";

/** Per-check contribution to the final score. */
export interface TrustScoreCheckBreakdown {
  checkId: CheckId;
  category: CheckCategory;
  result: CheckResultStatus;
  /** Points this check contributed (0–pointsAvailable). NA-checks contribute 0. */
  pointsContributed: number;
  /**
   * Maximum points this check could have contributed given the current set
   * of NA-marked checks in its category. NA-checks have `pointsAvailable: 0`.
   */
  pointsAvailable: number;
}

/** Per-category roll-up. */
export interface TrustScoreCategoryBreakdown {
  category: CheckCategory;
  pointsContributed: number;
  pointsAvailable: number;
}

/** Result of `computeTrustScore`. */
export interface TrustScoreOutput {
  /** 0–1000, integer. */
  score: number;
  grade: TrustScoreGrade;
  methodologyVersion: string;
  checkBreakdown: ReadonlyArray<TrustScoreCheckBreakdown>;
  categoryBreakdown: ReadonlyArray<TrustScoreCategoryBreakdown>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Errors
// ─────────────────────────────────────────────────────────────────────────────

export class InvalidMethodologyError extends Error {
  public readonly version: string;
  public readonly reason: string;

  public constructor(version: string, reason: string) {
    super(`Invalid methodology "${version}": ${reason}`);
    this.name = "InvalidMethodologyError";
    this.version = version;
    this.reason = reason;
  }
}

export class InvalidCheckResultsError extends Error {
  public readonly reason: string;

  public constructor(reason: string) {
    super(`Invalid check results: ${reason}`);
    this.name = "InvalidCheckResultsError";
    this.reason = reason;
  }
}
