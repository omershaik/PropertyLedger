import type {
  ApprovalRecord,
  EncumbranceRecord,
  LitigationRecord,
  PromoterRecord,
  PropertyIdentifier,
  ReraRecord,
  StateCode,
  TitleChainEntry,
  Ulpin,
} from "@propertyledger/core";
import {
  BaseDataSource,
  PropertyNotFoundError,
  type DataSourceCapability,
} from "./base.js";

/**
 * `ManualDataSource` — DataSource backed by an in-memory store the lawyer
 * (or operator) fills with what they collected.
 *
 * Use cases:
 *   - Properties whose state portal hasn't migrated yet (early Karnataka MVP).
 *   - Properties where automated scrapers fail and a panel lawyer transcribes
 *     the data.
 *   - Local dev and tests — no network, fully deterministic.
 *
 * Storage shape: a map keyed by canonical ULPIN. The pipeline always queries
 * by ULPIN (never by legacy identifier), so this is the simplest correct
 * indexing. Records are stored as ReadonlyArrays per capability.
 *
 * Provenance: every record returned has `sourceId: "manual"` and a
 * `fetchedAt` of "now" (or an injected clock for tests). The original
 * `evidenceUri` is preserved if the operator supplied one.
 *
 * Discipline:
 *   - Setters do NOT validate cross-record consistency. The audit pipeline
 *     and individual check runners do that.
 *   - The store is mutable but the records emitted are not — every fetchX
 *     returns a new array of new objects, so callers cannot retroactively
 *     mutate stored data.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

/** All record kinds for one property. */
interface ManualPropertyData {
  encumbrances: EncumbranceRecord[];
  titleChain: TitleChainEntry[];
  rera: ReraRecord[];
  litigation: LitigationRecord[];
  approvals: ApprovalRecord[];
  promoter: PromoterRecord[];
}

const SOURCE_ID = "manual";

/** Inputs to setters: same shape as the records minus the auto-stamped provenance. */
type Recordable<T> = Omit<T, "sourceId" | "fetchedAt">;

/** Optional injected clock for deterministic tests. */
export type ClockFn = () => Date;

export interface ManualDataSourceOptions {
  stateCode: StateCode;
  /** Override the clock used to stamp `fetchedAt` on returned records. */
  clock?: ClockFn;
}

// ─────────────────────────────────────────────────────────────────────────────
// Implementation
// ─────────────────────────────────────────────────────────────────────────────

export class ManualDataSource extends BaseDataSource {
  public readonly name = SOURCE_ID;
  public readonly stateCode: StateCode;
  public readonly capabilities: ReadonlyArray<DataSourceCapability> = [
    "encumbrance",
    "title-chain",
    "rera",
    "litigation",
    "approvals",
    "promoter-background",
    "ulpin-resolution",
  ];

  readonly #clock: ClockFn;
  readonly #properties = new Map<Ulpin, ManualPropertyData>();
  /** Map from `${stateCode}:${kind}:${value}` → ULPIN, for legacy lookups. */
  readonly #legacyIndex = new Map<string, Ulpin>();

  public constructor(options: ManualDataSourceOptions) {
    super();
    this.stateCode = options.stateCode;
    this.#clock = options.clock ?? (() => new Date());
  }

  // ─── Setters ─────────────────────────────────────────────────────────────

  /**
   * Register a canonical ULPIN, optionally with legacy identifier aliases.
   * Subsequent fetches keyed by the legacy identifiers will resolve to this
   * ULPIN.
   */
  public registerProperty(
    ulpin: Ulpin,
    legacyIdentifiers?: {
      khata?: string;
      surveyNumber?: string;
      pid?: string;
      igrDocNumber?: string;
      patta?: string;
    },
  ): void {
    if (!this.#properties.has(ulpin)) {
      this.#properties.set(ulpin, emptyData());
    }
    if (legacyIdentifiers === undefined) return;
    if (legacyIdentifiers.khata !== undefined) {
      this.#legacyIndex.set(legacyKey(this.stateCode, "khata", legacyIdentifiers.khata), ulpin);
    }
    if (legacyIdentifiers.surveyNumber !== undefined) {
      this.#legacyIndex.set(
        legacyKey(this.stateCode, "survey", legacyIdentifiers.surveyNumber),
        ulpin,
      );
    }
    if (legacyIdentifiers.pid !== undefined) {
      this.#legacyIndex.set(legacyKey(this.stateCode, "pid", legacyIdentifiers.pid), ulpin);
    }
    if (legacyIdentifiers.igrDocNumber !== undefined) {
      this.#legacyIndex.set(
        legacyKey(this.stateCode, "igr", legacyIdentifiers.igrDocNumber),
        ulpin,
      );
    }
    if (legacyIdentifiers.patta !== undefined) {
      this.#legacyIndex.set(legacyKey(this.stateCode, "patta", legacyIdentifiers.patta), ulpin);
    }
  }

  public addEncumbrance(ulpin: Ulpin, record: Recordable<EncumbranceRecord>): void {
    this.#dataFor(ulpin).encumbrances.push({ ...record, sourceId: SOURCE_ID, fetchedAt: this.#clock() });
  }

  public addTitleChainEntry(ulpin: Ulpin, record: Recordable<TitleChainEntry>): void {
    this.#dataFor(ulpin).titleChain.push({ ...record, sourceId: SOURCE_ID, fetchedAt: this.#clock() });
  }

  public addRera(ulpin: Ulpin, record: Recordable<ReraRecord>): void {
    this.#dataFor(ulpin).rera.push({ ...record, sourceId: SOURCE_ID, fetchedAt: this.#clock() });
  }

  public addLitigation(ulpin: Ulpin, record: Recordable<LitigationRecord>): void {
    this.#dataFor(ulpin).litigation.push({ ...record, sourceId: SOURCE_ID, fetchedAt: this.#clock() });
  }

  public addApproval(ulpin: Ulpin, record: Recordable<ApprovalRecord>): void {
    this.#dataFor(ulpin).approvals.push({ ...record, sourceId: SOURCE_ID, fetchedAt: this.#clock() });
  }

  public addPromoter(ulpin: Ulpin, record: Recordable<PromoterRecord>): void {
    this.#dataFor(ulpin).promoter.push({ ...record, sourceId: SOURCE_ID, fetchedAt: this.#clock() });
  }

  // ─── DataSource implementation ────────────────────────────────────────────

  public override async resolveUlpin(input: PropertyIdentifier): Promise<Ulpin> {
    const ulpin = this.#resolve(input);
    if (ulpin === undefined) {
      throw new PropertyNotFoundError(this.name, input);
    }
    return ulpin;
  }

  public override async fetchEncumbrance(input: PropertyIdentifier): Promise<EncumbranceRecord[]> {
    return this.#data(input)?.encumbrances.map((r) => ({ ...r })) ?? [];
  }

  public override async fetchTitleChain(input: PropertyIdentifier): Promise<TitleChainEntry[]> {
    return this.#data(input)?.titleChain.map((r) => ({ ...r })) ?? [];
  }

  public override async fetchRera(input: PropertyIdentifier): Promise<ReraRecord[]> {
    return this.#data(input)?.rera.map((r) => ({ ...r })) ?? [];
  }

  public override async fetchLitigation(input: PropertyIdentifier): Promise<LitigationRecord[]> {
    return this.#data(input)?.litigation.map((r) => ({ ...r })) ?? [];
  }

  public override async fetchApprovals(input: PropertyIdentifier): Promise<ApprovalRecord[]> {
    return this.#data(input)?.approvals.map((r) => ({ ...r })) ?? [];
  }

  public override async fetchPromoter(input: PropertyIdentifier): Promise<PromoterRecord[]> {
    return this.#data(input)?.promoter.map((r) => ({ ...r })) ?? [];
  }

  // ─── Internals ───────────────────────────────────────────────────────────

  #dataFor(ulpin: Ulpin): ManualPropertyData {
    let data = this.#properties.get(ulpin);
    if (data === undefined) {
      data = emptyData();
      this.#properties.set(ulpin, data);
    }
    return data;
  }

  #data(input: PropertyIdentifier): ManualPropertyData | undefined {
    const ulpin = this.#resolve(input);
    if (ulpin === undefined) return undefined;
    return this.#properties.get(ulpin);
  }

  #resolve(input: PropertyIdentifier): Ulpin | undefined {
    if (input.kind === "ulpin") {
      return this.#properties.has(input.ulpin) ? input.ulpin : undefined;
    }
    if (input.legacy.khata !== undefined) {
      const hit = this.#legacyIndex.get(legacyKey(input.stateCode, "khata", input.legacy.khata));
      if (hit !== undefined) return hit;
    }
    if (input.legacy.surveyNumber !== undefined) {
      const hit = this.#legacyIndex.get(legacyKey(input.stateCode, "survey", input.legacy.surveyNumber));
      if (hit !== undefined) return hit;
    }
    if (input.legacy.pid !== undefined) {
      const hit = this.#legacyIndex.get(legacyKey(input.stateCode, "pid", input.legacy.pid));
      if (hit !== undefined) return hit;
    }
    if (input.legacy.igrDocNumber !== undefined) {
      const hit = this.#legacyIndex.get(legacyKey(input.stateCode, "igr", input.legacy.igrDocNumber));
      if (hit !== undefined) return hit;
    }
    if (input.legacy.patta !== undefined) {
      const hit = this.#legacyIndex.get(legacyKey(input.stateCode, "patta", input.legacy.patta));
      if (hit !== undefined) return hit;
    }
    return undefined;
  }
}

function emptyData(): ManualPropertyData {
  return {
    encumbrances: [],
    titleChain: [],
    rera: [],
    litigation: [],
    approvals: [],
    promoter: [],
  };
}

function legacyKey(stateCode: StateCode, kind: string, value: string): string {
  return `${stateCode}:${kind}:${value}`;
}
