import type {
  LegacyIdentifiers,
  PropertyIdentifier,
  StateCode,
  Ulpin,
} from "@propertyledger/core";
import { normalizeUlpin } from "./format.js";
import { generateProvisionalUlpin } from "./provisional.js";

/**
 * `UlpinResolver` — maps any `PropertyIdentifier` to a canonical (or provisional)
 * ULPIN.
 *
 * This is the lookup contract every PropertyLedger component uses when it has
 * a state-specific identifier (khata, survey number, PID, IGR doc) and needs
 * the canonical ULPIN to key further work on. Implementations:
 *
 *   - `MemoryUlpinResolver` (this file) — in-memory, used by tests and local
 *     tooling.
 *   - `DbUlpinResolver` (future) — backed by the `properties` +
 *     `property_legacy_identifiers` tables in `@propertyledger/db`.
 *   - `BlockchainUlpinResolver` (future) — backed by the Avalanche-subnet
 *     property graph or, eventually, the National Blockchain Framework
 *     registry's API.
 *
 * The interface deliberately offers two surfaces:
 *
 *   - `lookup(...)` — return null when no mapping exists. Use in read paths
 *     where "I don't know" is a valid answer.
 *   - `resolveOrIssueProvisional(...)` — guarantees a ULPIN by minting a
 *     provisional one if no mapping exists. Use in ingest paths where every
 *     property must be keyed before an audit can run.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Interface
// ─────────────────────────────────────────────────────────────────────────────

export interface UlpinResolver {
  /**
   * Look up a property by any identifier. Returns null when no mapping is
   * known.
   */
  lookup(input: PropertyIdentifier): Promise<Ulpin | null>;

  /**
   * Look up a property; mint a provisional ULPIN if no mapping exists.
   *
   * Implementations must be idempotent: calling twice with the same input
   * (in any order) must return the same ULPIN.
   */
  resolveOrIssueProvisional(input: PropertyIdentifier): Promise<Ulpin>;

  /**
   * Record a known mapping. Used both when ingesting state-issued canonical
   * ULPINs and when associating new legacy identifiers to an existing record.
   *
   * Throws `UlpinConflictError` if the legacy identifier is already mapped to
   * a different ULPIN. Idempotent on identical re-registration.
   */
  register(args: RegisterUlpinArgs): Promise<Ulpin>;
}

export interface RegisterUlpinArgs {
  /** The canonical or provisional ULPIN to associate with the identifier(s). */
  ulpin: Ulpin;
  /** State this property sits in. */
  stateCode: StateCode;
  /** Legacy identifiers to associate with this ULPIN. */
  legacyIdentifiers?: LegacyIdentifiers;
}

export class UlpinConflictError extends Error {
  public readonly conflictingUlpin: Ulpin;
  public readonly attemptedUlpin: Ulpin;

  public constructor(attempted: Ulpin, conflicting: Ulpin) {
    super(
      `Identifier already maps to ULPIN "${conflicting}", refusing to remap to "${attempted}".`,
    );
    this.name = "UlpinConflictError";
    this.attemptedUlpin = attempted;
    this.conflictingUlpin = conflicting;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// MemoryUlpinResolver
// ─────────────────────────────────────────────────────────────────────────────

/**
 * In-memory resolver. Useful for tests, local development, and as a reference
 * implementation that documents the expected behaviour.
 *
 * Storage shape: a single map keyed by a synthetic string built from the
 * identifier kind. Canonical lookup is `ulpin:<ULPIN>`; legacy lookups are
 * `<state>:<kind>:<value>`. The mapped value is always a normalized ULPIN.
 */
export class MemoryUlpinResolver implements UlpinResolver {
  private readonly index = new Map<string, Ulpin>();

  public async lookup(input: PropertyIdentifier): Promise<Ulpin | null> {
    for (const key of identifierKeys(input)) {
      const hit = this.index.get(key);
      if (hit !== undefined) return hit;
    }
    return null;
  }

  public async resolveOrIssueProvisional(input: PropertyIdentifier): Promise<Ulpin> {
    const existing = await this.lookup(input);
    if (existing !== null) return existing;

    if (input.kind === "ulpin") {
      // Caller passed a ULPIN we've never seen. Trust them — record it so the
      // next call returns the same value.
      const normalized = normalizeUlpin(input.ulpin);
      this.indexUlpin(normalized);
      return normalized;
    }

    const fresh = generateProvisionalUlpin({ stateCode: input.stateCode });
    this.indexUlpin(fresh);
    for (const key of legacyIdentifierKeys(input.stateCode, input.legacy)) {
      this.index.set(key, fresh);
    }
    return fresh;
  }

  public async register(args: RegisterUlpinArgs): Promise<Ulpin> {
    const normalized = normalizeUlpin(args.ulpin);
    this.indexUlpin(normalized);

    if (args.legacyIdentifiers !== undefined) {
      for (const key of legacyIdentifierKeys(args.stateCode, args.legacyIdentifiers)) {
        const existing = this.index.get(key);
        if (existing !== undefined && existing !== normalized) {
          throw new UlpinConflictError(normalized, existing);
        }
        this.index.set(key, normalized);
      }
    }
    return normalized;
  }

  private indexUlpin(ulpin: Ulpin): void {
    this.index.set(`ulpin:${ulpin}`, ulpin);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal: identifier → key encoding
// ─────────────────────────────────────────────────────────────────────────────

function identifierKeys(input: PropertyIdentifier): readonly string[] {
  if (input.kind === "ulpin") {
    return [`ulpin:${normalizeUlpin(input.ulpin)}`];
  }
  return legacyIdentifierKeys(input.stateCode, input.legacy);
}

function legacyIdentifierKeys(
  stateCode: StateCode,
  legacy: LegacyIdentifiers,
): readonly string[] {
  const keys: string[] = [];
  if (legacy.khata !== undefined) keys.push(`${stateCode}:khata:${legacy.khata}`);
  if (legacy.surveyNumber !== undefined) keys.push(`${stateCode}:survey:${legacy.surveyNumber}`);
  if (legacy.pid !== undefined) keys.push(`${stateCode}:pid:${legacy.pid}`);
  if (legacy.igrDocNumber !== undefined) keys.push(`${stateCode}:igr:${legacy.igrDocNumber}`);
  if (legacy.patta !== undefined) keys.push(`${stateCode}:patta:${legacy.patta}`);
  return keys;
}
