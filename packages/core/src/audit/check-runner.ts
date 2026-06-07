import type {
  ApprovalRecord,
  EncumbranceRecord,
  LitigationRecord,
  PromoterRecord,
  PropertyRecord,
  ReraRecord,
  TitleChainEntry,
} from "../property/index.js";
import type { CheckId, CheckResultStatus } from "./types.js";

/**
 * Check runners — the per-check evaluation logic.
 *
 * The audit pipeline invokes one runner per `CheckSpec` in the methodology.
 * Each runner sees the full `CheckRunnerContext` (the property + every record
 * type the data sources returned, aggregated across sources) and returns a
 * `CheckResultStatus` plus optional evidence URIs and notes.
 *
 * Discipline:
 *   - Runners must be PURE. No I/O, no clocks, no randomness. The pipeline
 *     is reproducible only if every runner is.
 *   - Runners are async by signature (so future implementations may need to
 *     await something), but should generally complete synchronously today.
 *   - If a runner throws, the pipeline aborts. This is intentional —
 *     swallowing a failure would silently mark a check as something it isn't.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Context — everything a runner can see
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Aggregated property facts the runners evaluate against. Built by the
 * pipeline by querying every DataSource that supports each capability and
 * concatenating the results.
 *
 * Every list is sorted deterministically by the pipeline before being passed
 * in (see `aggregateRecords` in pipeline.ts) so runners can rely on order.
 */
export interface CheckRunnerContext {
  property: PropertyRecord;
  encumbrances: ReadonlyArray<EncumbranceRecord>;
  titleChain: ReadonlyArray<TitleChainEntry>;
  rera: ReadonlyArray<ReraRecord>;
  litigation: ReadonlyArray<LitigationRecord>;
  approvals: ReadonlyArray<ApprovalRecord>;
  promoter: ReadonlyArray<PromoterRecord>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Runner shape
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A runner's verdict. Spread into the CheckResult by the pipeline.
 *
 * `evidenceUris` and `notes` are optional but strongly encouraged — they're
 * what the public verification page surfaces under "How this score was
 * calculated".
 */
export interface CheckRunnerVerdict {
  result: CheckResultStatus;
  evidenceUris?: ReadonlyArray<string>;
  notes?: string;
}

/** A check runner: pure function from context to verdict. */
export type CheckRunnerFn = (ctx: CheckRunnerContext) => Promise<CheckRunnerVerdict>;

/** Map from check id → runner. */
export type CheckRunnerRegistry = ReadonlyMap<CheckId, CheckRunnerFn>;

// ─────────────────────────────────────────────────────────────────────────────
// Errors
// ─────────────────────────────────────────────────────────────────────────────

export class MissingCheckRunnerError extends Error {
  public readonly checkIds: ReadonlyArray<CheckId>;

  public constructor(checkIds: ReadonlyArray<CheckId>) {
    super(
      `No runner registered for check id(s): ${checkIds.join(", ")}. Every check on the methodology must have a registered runner before scoring.`,
    );
    this.name = "MissingCheckRunnerError";
    this.checkIds = checkIds;
  }
}
