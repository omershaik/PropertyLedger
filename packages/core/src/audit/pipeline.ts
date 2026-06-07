import {
  signCertificate,
  type CertificateContent,
  type CertificateIssuer,
  type SignedCertificate,
} from "../certificate/index.js";
import type {
  ApprovalRecord,
  DataSourceCapability,
  EncumbranceRecord,
  LitigationRecord,
  PromoterRecord,
  PropertyDataSource,
  PropertyIdentifier,
  PropertyRecord,
  ReraRecord,
  TitleChainEntry,
} from "../property/index.js";
import {
  MissingCheckRunnerError,
  type CheckRunnerContext,
  type CheckRunnerRegistry,
} from "./check-runner.js";
import {
  computeTrustScore,
  type ComputeTrustScoreOptions,
} from "./scoring.js";
import {
  type CheckResult,
  type Methodology,
  type TrustScoreOutput,
} from "./types.js";

/**
 * runAudit — pure orchestration of one audit run.
 *
 * Input  : property + methodology + data sources + per-check runners + issuer
 * Output : SignedCertificate (plus the underlying TrustScoreOutput so callers
 *          can persist the per-check breakdown to `audit_check_results`)
 *
 * Steps:
 *   1. Validate every check on the methodology has a registered runner.
 *      Fail fast — silent NA would corrupt the audit.
 *   2. For each capability, query every DataSource that supports it. Concat
 *      results in source order, then sort deterministically inside the
 *      pipeline so the runner sees a stable view.
 *   3. Build the CheckRunnerContext.
 *   4. Run every check (sequentially — runners are pure; parallelism would
 *      buy nothing and complicates failure modes).
 *   5. Compute Trust Score from check results.
 *   6. Build CertificateContent.
 *   7. Sign with the issuer.
 *   8. Return.
 *
 * The pipeline is async because DataSources and runners are async by
 * signature. Today most operations resolve synchronously; tomorrow they
 * may hit a database or RPC.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Public input/output
// ─────────────────────────────────────────────────────────────────────────────

export interface RunAuditInput {
  /** The property under audit. The pipeline does not resolve ULPIN — the caller does that upstream. */
  property: PropertyRecord;
  /** Methodology to score against. */
  methodology: Methodology;
  /**
   * DataSources to query. The pipeline calls every source that declares the
   * capability for a given fetch. Sources without the capability are skipped.
   */
  dataSources: ReadonlyArray<PropertyDataSource>;
  /** Per-check runner functions. Every check on the methodology must have one. */
  runners: CheckRunnerRegistry;
  /** Issuer that signs the final certificate. */
  issuer: CertificateIssuer;
  /** Metadata that can't be derived from the property/methodology alone. */
  certificate: {
    certificateId: string;
    projectName: string;
    developerName: string;
    /** When the audit was published. The certificate's `issuedAt`. */
    issuedAt: Date;
    /** When the certificate expires. Defaults to `issuedAt + 12 months`. */
    validUntil?: Date;
  };
  /** Override `signedAt` on the envelope. Production should not pass this. */
  signedAt?: Date;
  /** Pass-through to `computeTrustScore`. Most callers leave this alone. */
  scoringOptions?: ComputeTrustScoreOptions;
}

export interface RunAuditOutput {
  signed: SignedCertificate;
  score: TrustScoreOutput;
  /** The aggregated context the runners saw — useful for persistence + audit logs. */
  context: CheckRunnerContext;
}

// ─────────────────────────────────────────────────────────────────────────────
// Implementation
// ─────────────────────────────────────────────────────────────────────────────

export async function runAudit(input: RunAuditInput): Promise<RunAuditOutput> {
  // 1. Validate runner coverage.
  const missing: string[] = [];
  for (const check of input.methodology.checks) {
    if (!input.runners.has(check.id)) missing.push(check.id);
  }
  if (missing.length > 0) {
    throw new MissingCheckRunnerError(missing);
  }

  // 2. Aggregate data from every source that declares each capability.
  const identifier: PropertyIdentifier = { kind: "ulpin", ulpin: input.property.ulpin };
  const context = await aggregateContext(input.property, input.dataSources, identifier);

  // 3+4. Run each check.
  const results: CheckResult[] = [];
  for (const check of input.methodology.checks) {
    const runner = input.runners.get(check.id);
    // Validated above; defensive null-check.
    if (runner === undefined) throw new MissingCheckRunnerError([check.id]);
    const verdict = await runner(context);
    results.push({
      checkId: check.id,
      result: verdict.result,
      ...(verdict.evidenceUris !== undefined ? { evidenceUris: verdict.evidenceUris } : {}),
      ...(verdict.notes !== undefined ? { notes: verdict.notes } : {}),
    });
  }

  // 5. Score.
  const score = computeTrustScore(input.methodology, results, input.scoringOptions);

  // 6. Build certificate content.
  const validUntil =
    input.certificate.validUntil ??
    new Date(input.certificate.issuedAt.getTime() + ONE_YEAR_MS);
  const content: CertificateContent = {
    certificateId: input.certificate.certificateId,
    ulpin: input.property.ulpin,
    projectName: input.certificate.projectName,
    developerName: input.certificate.developerName,
    trustScore: score.score,
    grade: score.grade,
    methodologyVersion: input.methodology.version,
    issuedAt: input.certificate.issuedAt,
    validUntil,
  };

  // 7. Sign.
  const signed = await signCertificate(content, input.issuer, {
    ...(input.signedAt !== undefined ? { signedAt: input.signedAt } : {}),
  });

  return { signed, score, context };
}

// ─────────────────────────────────────────────────────────────────────────────
// Internals
// ─────────────────────────────────────────────────────────────────────────────

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

async function aggregateContext(
  property: PropertyRecord,
  sources: ReadonlyArray<PropertyDataSource>,
  identifier: PropertyIdentifier,
): Promise<CheckRunnerContext> {
  const [encumbrances, titleChain, rera, litigation, approvals, promoter] = await Promise.all([
    fetchAcross(sources, "encumbrance", (s) => s.fetchEncumbrance(identifier)),
    fetchAcross(sources, "title-chain", (s) => s.fetchTitleChain(identifier)),
    fetchAcross(sources, "rera", (s) => s.fetchRera(identifier)),
    fetchAcross(sources, "litigation", (s) => s.fetchLitigation(identifier)),
    fetchAcross(sources, "approvals", (s) => s.fetchApprovals(identifier)),
    fetchAcross(sources, "promoter-background", (s) => s.fetchPromoter(identifier)),
  ]);

  return {
    property,
    encumbrances: sortRecords(encumbrances, (r) => r.registeredAt.getTime()),
    titleChain: sortRecords(titleChain, (r) => r.fromDate.getTime()),
    rera: sortRecords(rera, (r) => r.registrationNumber),
    litigation: sortRecords(litigation, (r) => r.filedAt.getTime()),
    approvals: sortRecords(approvals, (r) => r.issuedAt.getTime()),
    promoter: sortRecords(promoter, (r) => r.entityIdentifier),
  };
}

async function fetchAcross<R>(
  sources: ReadonlyArray<PropertyDataSource>,
  capability: DataSourceCapability,
  fetcher: (s: PropertyDataSource) => Promise<ReadonlyArray<R>>,
): Promise<R[]> {
  const out: R[] = [];
  for (const s of sources) {
    if (!s.capabilities.includes(capability)) continue;
    const res = await fetcher(s);
    out.push(...res);
  }
  return out;
}

/**
 * Sort records by a key extractor. Stable across sources and runs — necessary
 * for runner determinism. Deduplicates by reference identity but does NOT
 * deduplicate semantically — if two sources return the same encumbrance with
 * different metadata, both appear (the runner can decide what to do).
 */
function sortRecords<R, K extends number | string>(records: R[], key: (r: R) => K): R[] {
  return [...records].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka < kb) return -1;
    if (ka > kb) return 1;
    return 0;
  });
}

// Re-export for the test file's convenience and for the public API surface.
export type { CheckRunnerContext, CheckRunnerRegistry } from "./check-runner.js";
export {
  MissingCheckRunnerError,
} from "./check-runner.js";
// Convenience exports of the record types — callers building runners often
// need them.
export type {
  ApprovalRecord,
  EncumbranceRecord,
  LitigationRecord,
  PromoterRecord,
  ReraRecord,
  TitleChainEntry,
};
