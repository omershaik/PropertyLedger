/**
 * The DataSource interface — every external property data source flows through here.
 *
 * This is the single most important architectural piece in the codebase
 * (CLAUDE.md, Architectural Principle 2). Audit logic, the Trust Score engine,
 * and any other consumer NEVER branches on the concrete source. They accept
 * `DataSource[]`, query the union, and treat each source as interchangeable
 * within its declared capabilities.
 *
 * When the National Blockchain Framework registry APIs go live, we add a new
 * `BlockchainRegistryDataSource` implementation. Zero changes to scoring code.
 *
 * If you find yourself wanting source-specific behaviour in consumer code:
 *   1. Stop.
 *   2. Add a capability flag to `DataSourceCapability` and dispatch on that.
 *   3. Or extend the interface with a new method that all sources implement
 *      (with the unsupported ones throwing `UnsupportedCapabilityError`).
 *
 * Implementations live as siblings of this file: `kaveri.ts`, `bhoomi.ts`,
 * `rera-ka.ts`, `ecourts.ts`, `landeed.ts`, `manual.ts`, etc.
 */

import type {
  ApprovalRecord,
  DataSourceCapability,
  EncumbranceRecord,
  LitigationRecord,
  PromoterRecord,
  PropertyIdentifier,
  ReraRecord,
  SourcedRecord,
  StateCode,
  TitleChainEntry,
} from "@propertyledger/core";

// Re-export the record shapes so existing consumers that import them from
// "@propertyledger/data-sources" keep working.
export type {
  ApprovalRecord,
  DataSourceCapability,
  EncumbranceRecord,
  LitigationRecord,
  PromoterRecord,
  ReraRecord,
  SourcedRecord,
  TitleChainEntry,
};

// Record shapes (EncumbranceRecord, TitleChainEntry, ReraRecord, LitigationRecord,
// ApprovalRecord, PromoterRecord, SourcedRecord) live in @propertyledger/core
// and are re-exported above for back-compat.

// ─────────────────────────────────────────────────────────────────────────────
// Errors
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Thrown by a `DataSource` when asked for a capability it does not provide.
 * Consumers should treat this as a programmer error (they should check
 * `source.capabilities` first), not as a runtime data condition.
 */
export class UnsupportedCapabilityError extends Error {
  public readonly source: string;
  public readonly capability: DataSourceCapability;

  public constructor(source: string, capability: DataSourceCapability) {
    super(`DataSource "${source}" does not support capability "${capability}".`);
    this.name = "UnsupportedCapabilityError";
    this.source = source;
    this.capability = capability;
  }
}

/**
 * Thrown when a property cannot be found in a source. Distinct from a
 * transport error so consumers can decide whether to fall through to another
 * source or treat the absence as a finding.
 */
export class PropertyNotFoundError extends Error {
  public readonly source: string;
  public readonly identifier: PropertyIdentifier;

  public constructor(source: string, identifier: PropertyIdentifier) {
    super(`Property not found in source "${source}".`);
    this.name = "PropertyNotFoundError";
    this.source = source;
    this.identifier = identifier;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// The interface
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The contract every external property data source implements.
 *
 * Methods that aren't relevant to a given source should throw
 * `UnsupportedCapabilityError`. Consumers must check `capabilities` before
 * calling — extending `BaseDataSource` gives you that safety automatically.
 */
export interface DataSource {
  /** Stable machine identifier, e.g. "kaveri", "bhoomi", "landeed", "manual". */
  readonly name: string;

  /** State this source covers. Sources are state-scoped by design. */
  readonly stateCode: StateCode;

  /** What this source can answer. Drives consumer dispatch. */
  readonly capabilities: ReadonlyArray<DataSourceCapability>;

  /**
   * Resolve a `PropertyIdentifier` to a canonical ULPIN. Sources that don't
   * issue or resolve ULPINs should declare no `ulpin-resolution` capability.
   */
  resolveUlpin(input: PropertyIdentifier): Promise<string>;

  fetchEncumbrance(input: PropertyIdentifier): Promise<EncumbranceRecord[]>;
  fetchTitleChain(input: PropertyIdentifier): Promise<TitleChainEntry[]>;
  fetchRera(input: PropertyIdentifier): Promise<ReraRecord[]>;
  fetchLitigation(input: PropertyIdentifier): Promise<LitigationRecord[]>;
  fetchApprovals(input: PropertyIdentifier): Promise<ApprovalRecord[]>;
  fetchPromoter(input: PropertyIdentifier): Promise<PromoterRecord[]>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Base class
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Convenience base class for `DataSource` implementations.
 *
 * Default behaviour for every fetch method is to throw
 * `UnsupportedCapabilityError`. Subclasses override only the methods whose
 * capabilities they declare. This means a partial implementation can never
 * silently return the wrong shape — it fails loudly.
 */
export abstract class BaseDataSource implements DataSource {
  public abstract readonly name: string;
  public abstract readonly stateCode: StateCode;
  public abstract readonly capabilities: ReadonlyArray<DataSourceCapability>;

  protected unsupported(capability: DataSourceCapability): never {
    throw new UnsupportedCapabilityError(this.name, capability);
  }

  public resolveUlpin(_input: PropertyIdentifier): Promise<string> {
    this.unsupported("ulpin-resolution");
  }

  public fetchEncumbrance(_input: PropertyIdentifier): Promise<EncumbranceRecord[]> {
    this.unsupported("encumbrance");
  }

  public fetchTitleChain(_input: PropertyIdentifier): Promise<TitleChainEntry[]> {
    this.unsupported("title-chain");
  }

  public fetchRera(_input: PropertyIdentifier): Promise<ReraRecord[]> {
    this.unsupported("rera");
  }

  public fetchLitigation(_input: PropertyIdentifier): Promise<LitigationRecord[]> {
    this.unsupported("litigation");
  }

  public fetchApprovals(_input: PropertyIdentifier): Promise<ApprovalRecord[]> {
    this.unsupported("approvals");
  }

  public fetchPromoter(_input: PropertyIdentifier): Promise<PromoterRecord[]> {
    this.unsupported("promoter-background");
  }
}
