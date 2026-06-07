/**
 * Property record shapes.
 *
 * These describe property facts as they appear once normalized — the canonical
 * shape the audit pipeline consumes. They are deliberately decoupled from the
 * source that produced them: a `EncumbranceRecord` looks the same whether it
 * came from Kaveri 2.0, Landeed, or a manually entered lawyer note.
 *
 * The DataSource interface (in @propertyledger/data-sources) returns these
 * shapes from its fetch methods; the audit pipeline (in @propertyledger/core)
 * consumes them when running checks.
 *
 * Why these live in core rather than data-sources:
 *   - They are domain types, not source-implementation details.
 *   - Putting them in core lets the audit pipeline reference them without
 *     creating a circular dependency from core → data-sources.
 *   - Moving them later would require touching every consumer.
 */

/**
 * Common provenance fields stamped on every record returned by a DataSource.
 *
 * Every fact downstream of a DataSource carries these so the audit trail can
 * answer "where did this come from, and when was it last seen?" without
 * needing to re-query.
 */
export interface SourcedRecord {
  /** The DataSource.name that produced this record (e.g., "kaveri", "manual"). */
  sourceId: string;
  /** When this record was fetched (UTC). */
  fetchedAt: Date;
  /** Optional URI to the source document the source can cite for this fact. */
  evidenceUri?: string;
}

export interface EncumbranceRecord extends SourcedRecord {
  /** When the encumbrance was registered with the sub-registrar. */
  registeredAt: Date;
  encumbranceType: "mortgage" | "lien" | "charge" | "lease" | "other";
  counterparty: string;
  amount?: { value: string; currency: "INR" };
  documentNumber?: string;
  /** True when the encumbrance has subsequently been released. */
  isReleased: boolean;
  releasedAt?: Date;
}

export interface TitleChainEntry extends SourcedRecord {
  /** Hashed identifier — never store cleartext PII at this layer. */
  ownerHash: string;
  fromDate: Date;
  toDate?: Date;
  /** Source instrument transferring title to this owner. */
  acquisitionType: "sale" | "gift" | "will" | "partition" | "court-order" | "inheritance";
  documentNumber?: string;
}

export interface ReraRecord extends SourcedRecord {
  registrationNumber: string;
  status: "active" | "expired" | "cancelled" | "suspended" | "completed";
  validUntil?: Date;
  promoterName: string;
}

export interface LitigationRecord extends SourcedRecord {
  forum: "district-court" | "high-court" | "supreme-court" | "nclt" | "consumer-forum";
  caseNumber: string;
  filedAt: Date;
  nature: string;
  status: "pending" | "disposed";
  impact: "low" | "medium" | "high";
}

export interface ApprovalRecord extends SourcedRecord {
  approvalType:
    | "occupancy-certificate"
    | "completion-certificate"
    | "building-plan-sanction"
    | "fire-noc"
    | "environmental-clearance"
    | "land-use-conversion"
    | "other";
  issuingAuthority: string;
  referenceNumber: string;
  issuedAt: Date;
  isRevoked: boolean;
}

export interface PromoterRecord extends SourcedRecord {
  /** DIN (Director Identification Number), CIN, or hashed entity identifier. */
  entityIdentifier: string;
  entityName: string;
  flags: ReadonlyArray<{
    kind: "ibbi-defaulter" | "rera-blacklist" | "nclt-history" | "mca-disqualified" | "other";
    detail: string;
    sourceUri?: string;
  }>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Data source capability + structural interface
// ─────────────────────────────────────────────────────────────────────────────
//
// Defined here (rather than in @propertyledger/data-sources) so that the
// audit pipeline can depend on these without forming a circular package
// dependency. The `DataSource` interface in @propertyledger/data-sources
// re-exports the capability and naturally satisfies the structural shape.

import type { PropertyIdentifier } from "./types.js";

/**
 * What a data source can answer. Drives consumer dispatch — the pipeline
 * only calls a source's `fetchX` if its `capabilities` include the matching
 * capability.
 */
export type DataSourceCapability =
  | "encumbrance"
  | "title-chain"
  | "rera"
  | "litigation"
  | "approvals"
  | "promoter-background"
  | "ulpin-resolution";

/**
 * Minimal structural shape the audit pipeline depends on. Any concrete
 * `DataSource` (from @propertyledger/data-sources) satisfies this through
 * structural typing — no explicit `implements` needed.
 *
 * The full `DataSource` interface adds `stateCode` and `resolveUlpin`, neither
 * of which the pipeline currently needs to know about.
 */
export interface PropertyDataSource {
  readonly name: string;
  readonly capabilities: ReadonlyArray<DataSourceCapability>;
  fetchEncumbrance(input: PropertyIdentifier): Promise<ReadonlyArray<EncumbranceRecord>>;
  fetchTitleChain(input: PropertyIdentifier): Promise<ReadonlyArray<TitleChainEntry>>;
  fetchRera(input: PropertyIdentifier): Promise<ReadonlyArray<ReraRecord>>;
  fetchLitigation(input: PropertyIdentifier): Promise<ReadonlyArray<LitigationRecord>>;
  fetchApprovals(input: PropertyIdentifier): Promise<ReadonlyArray<ApprovalRecord>>;
  fetchPromoter(input: PropertyIdentifier): Promise<ReadonlyArray<PromoterRecord>>;
}
