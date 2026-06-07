import {
  type CheckCategory,
  type CheckResult,
  type CheckResultStatus,
  type CheckSpec,
  InvalidCheckResultsError,
  type Methodology,
  type TrustScoreCategoryBreakdown,
  type TrustScoreCheckBreakdown,
  type TrustScoreGrade,
  type TrustScoreOutput,
} from "./types.js";

/**
 * Trust Score computation — pure, deterministic, explainable.
 *
 * Algorithm (per CLAUDE.md, Architectural Principle 5):
 *
 *   1. Validate the inputs: every result must reference a check on the
 *      methodology, and every check on the methodology must have exactly one
 *      result.
 *   2. For each category, determine which checks are *applicable* (everything
 *      except `na`). NA checks contribute zero and are excluded from the
 *      denominator, so the audit is not penalised for asking a question that
 *      doesn't apply.
 *   3. Within an applicable category, distribute the category's basis-point
 *      share proportionally to each applicable check by `check.weight`.
 *   4. Each check earns: full share on `pass`, half share on `partial`, zero
 *      on `fail`.
 *   5. Sum across categories. The final score is rounded to an integer in
 *      [0, 1000].
 *   6. Grade is derived from the final score band.
 *
 * If every check in a category is `na`, the score cannot be honestly computed
 * for that category — we throw rather than silently re-distribute that
 * weight, because masking such a hole would risk producing a high-looking
 * score for an audit that didn't actually examine a major dimension.
 *
 * Numeric notes: all interior math is in basis points × weight units (always
 * integers and within JS Number safe range for any realistic methodology).
 * The single rounding step is at the end, so the breakdown numbers and the
 * final score are internally consistent up to a rounding error of < 1 point.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

export interface ComputeTrustScoreOptions {
  /**
   * Permit checks marked `exampleOnly: true` in the methodology to participate
   * in scoring. Off by default so example-only catalogs cannot accidentally
   * issue real Trust Scores.
   *
   * Tests and local development pass `true`. Production scoring sets this off
   * (the default), forcing every check to be a real, signed-off question.
   */
  allowExampleChecks?: boolean;
}

export function computeTrustScore(
  methodology: Methodology,
  results: ReadonlyArray<CheckResult>,
  options: ComputeTrustScoreOptions = {},
): TrustScoreOutput {
  const allowExample = options.allowExampleChecks ?? false;

  validateResultsAgainstMethodology(methodology, results, allowExample);

  // Index by id for O(1) lookups.
  const checkById = new Map<string, CheckSpec>();
  for (const c of methodology.checks) checkById.set(c.id, c);
  const resultById = new Map<string, CheckResult>();
  for (const r of results) resultById.set(r.checkId, r);

  // Group checks by category.
  const checksByCategory = new Map<CheckCategory, CheckSpec[]>();
  for (const c of methodology.checks) {
    const list = checksByCategory.get(c.category) ?? [];
    list.push(c);
    checksByCategory.set(c.category, list);
  }

  const checkBreakdown: TrustScoreCheckBreakdown[] = [];
  const categoryBreakdown: TrustScoreCategoryBreakdown[] = [];
  let totalPointsContributed = 0;

  for (const cat of methodology.categories) {
    const categoryChecks = checksByCategory.get(cat.id) ?? [];

    // Partition into applicable (not NA) and NA.
    const applicable: Array<{ spec: CheckSpec; result: CheckResult }> = [];
    const naChecks: Array<{ spec: CheckSpec; result: CheckResult }> = [];
    for (const spec of categoryChecks) {
      const r = resultById.get(spec.id);
      // The validate step above guarantees `r` exists.
      if (r === undefined) {
        throw new InvalidCheckResultsError(`internal: missing result for "${spec.id}"`);
      }
      if (r.result === "na") naChecks.push({ spec, result: r });
      else applicable.push({ spec, result: r });
    }

    if (applicable.length === 0) {
      throw new InvalidCheckResultsError(
        `every check in category "${cat.id}" is marked NA. Re-examine and provide at least one applicable result before scoring.`,
      );
    }

    // Sum of weights for applicable checks — denominator for distribution.
    const totalApplicableWeight = applicable.reduce((s, c) => s + c.spec.weight, 0);
    // Category's slice of the 1000-point pool, expressed in basis points.
    const categoryPoolBp = cat.weightBp; // 0..10000, contributes weightBp/10 to score (since 10000bp = 1000pts)

    let categoryPointsContributed = 0;
    let categoryPointsAvailable = 0;

    // Apply NA breakdown entries first (always zero, in stable id order via sort below).
    for (const { spec, result } of naChecks) {
      checkBreakdown.push({
        checkId: spec.id,
        category: spec.category,
        result: result.result,
        pointsContributed: 0,
        pointsAvailable: 0,
      });
    }

    for (const { spec, result } of applicable) {
      // Available points for this check, before result.
      // Math: (weight / totalApplicableWeight) * (categoryPoolBp / 10000) * 1000
      //     = (weight * categoryPoolBp) / (totalApplicableWeight * 10)
      const availableTimes10 = (spec.weight * categoryPoolBp) / totalApplicableWeight;
      const pointsAvailable = availableTimes10 / 10;
      const multiplier = resultMultiplier(result.result);
      const pointsContributed = pointsAvailable * multiplier;

      categoryPointsAvailable += pointsAvailable;
      categoryPointsContributed += pointsContributed;

      checkBreakdown.push({
        checkId: spec.id,
        category: spec.category,
        result: result.result,
        pointsContributed: roundToTwo(pointsContributed),
        pointsAvailable: roundToTwo(pointsAvailable),
      });
    }

    categoryBreakdown.push({
      category: cat.id,
      pointsContributed: roundToTwo(categoryPointsContributed),
      pointsAvailable: roundToTwo(categoryPointsAvailable),
    });
    totalPointsContributed += categoryPointsContributed;
  }

  // Stable sort breakdown for deterministic output.
  checkBreakdown.sort((a, b) => (a.checkId < b.checkId ? -1 : a.checkId > b.checkId ? 1 : 0));

  const score = clamp(Math.round(totalPointsContributed), 0, 1000);
  return {
    score,
    grade: deriveGrade(score),
    methodologyVersion: methodology.version,
    checkBreakdown,
    categoryBreakdown,
  };
}

/**
 * CLAUDE.md grade bands:
 *   A: 850 ≤ score
 *   B: 700–849
 *   C: 500–699
 *   D:        score < 500
 */
export function deriveGrade(score: number): TrustScoreGrade {
  if (score >= 850) return "A";
  if (score >= 700) return "B";
  if (score >= 500) return "C";
  return "D";
}

// ─────────────────────────────────────────────────────────────────────────────
// Internals
// ─────────────────────────────────────────────────────────────────────────────

function resultMultiplier(status: CheckResultStatus): number {
  switch (status) {
    case "pass":
      return 1;
    case "partial":
      return 0.5;
    case "fail":
      return 0;
    case "na":
      // NA is excluded earlier; this is unreachable but keeps the switch exhaustive.
      return 0;
  }
}

function validateResultsAgainstMethodology(
  methodology: Methodology,
  results: ReadonlyArray<CheckResult>,
  allowExample: boolean,
): void {
  // Refuse to score against an example-only catalog unless explicitly opted in.
  if (!allowExample) {
    const exampleIds = methodology.checks
      .filter((c) => c.exampleOnly === true)
      .map((c) => c.id);
    if (exampleIds.length > 0) {
      throw new InvalidCheckResultsError(
        `methodology "${methodology.version}" contains example-only checks (${exampleIds.join(", ")}); pass { allowExampleChecks: true } to score against it (only valid for tests / local dev)`,
      );
    }
  }

  const knownIds = new Set(methodology.checks.map((c) => c.id));
  const seenIds = new Set<string>();

  for (const r of results) {
    if (!knownIds.has(r.checkId)) {
      throw new InvalidCheckResultsError(
        `result references unknown check id "${r.checkId}" (not in methodology "${methodology.version}")`,
      );
    }
    if (seenIds.has(r.checkId)) {
      throw new InvalidCheckResultsError(`duplicate result for check "${r.checkId}"`);
    }
    seenIds.add(r.checkId);
  }
  for (const id of knownIds) {
    if (!seenIds.has(id)) {
      throw new InvalidCheckResultsError(
        `missing result for check "${id}" — every check in the methodology must have exactly one result`,
      );
    }
  }
}

function clamp(n: number, min: number, max: number): number {
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

/** Round to 2 decimal places — used in the breakdown for human readability. */
function roundToTwo(n: number): number {
  return Math.round(n * 100) / 100;
}
