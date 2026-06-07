/**
 * Property events — the source of truth for property state.
 *
 * CLAUDE.md, Architectural Principle 3: we never UPDATE a property record in
 * place. We append events. The "current state" of a property (current owner,
 * current encumbrances, current RERA status) is a *projection* of the event
 * stream, computed in `packages/core` and never stored as ground truth.
 *
 * This shape is also what the audit pipeline emits when a `DataSource` returns
 * fresh data, and what we will eventually consume from blockchain registry
 * APIs when those go live — same shape, different ingestion path.
 */

import type { Ulpin } from "./types.js";

/**
 * Common metadata on every event. Kept in a base interface so each event
 * variant only declares what's new.
 */
interface PropertyEventBase {
  /** The property this event describes. Canonical ULPIN, never a legacy id. */
  ulpin: Ulpin;
  /**
   * When this event happened in the real world (e.g., date the encumbrance
   * was registered with the sub-registrar).
   */
  observedAt: Date;
  /**
   * When PropertyLedger learned about this event (when our worker recorded it).
   * Distinct from `observedAt` because we often discover things weeks after
   * they happened.
   */
  recordedAt: Date;
  /**
   * Identifier of the `DataSource` (or other origin) that produced this event.
   * Examples: "kaveri", "bhoomi", "rera-ka", "ecourts", "manual-lawyer".
   */
  sourceId: string;
  /** Optional URI to the source document (S3 / Supabase Storage URL). */
  evidenceUri?: string;
}

/** Encumbrance entered on the property (mortgage, lien, charge, lease). */
export interface EncumbranceAddedEvent extends PropertyEventBase {
  type: "EncumbranceAdded";
  data: {
    encumbranceType: "mortgage" | "lien" | "charge" | "lease" | "other";
    counterparty: string;
    amount?: { value: string; currency: "INR" };
    documentNumber?: string;
  };
}

/** Encumbrance lifted (loan closed, lease expired, charge released). */
export interface EncumbranceReleasedEvent extends PropertyEventBase {
  type: "EncumbranceReleased";
  data: {
    /** Reference back to the original encumbrance, if known. */
    originalDocumentNumber?: string;
    releaseDocumentNumber?: string;
  };
}

/** Ownership transferred from one party to another (sale, gift, will, partition). */
export interface OwnershipTransferredEvent extends PropertyEventBase {
  type: "OwnershipTransferred";
  data: {
    /** Hashed identifier — we never store cleartext PII at the event layer. */
    fromOwnerHash: string;
    toOwnerHash: string;
    transferType: "sale" | "gift" | "will" | "partition" | "court-order";
    documentNumber?: string;
  };
}

/** A litigation matter filed that touches this property. */
export interface LitigationFiledEvent extends PropertyEventBase {
  type: "LitigationFiled";
  data: {
    forum: "district-court" | "high-court" | "supreme-court" | "nclt" | "consumer-forum";
    caseNumber: string;
    nature: string;
    impact: "low" | "medium" | "high";
  };
}

/** A litigation matter disposed of (resolved, dismissed, withdrawn). */
export interface LitigationDisposedEvent extends PropertyEventBase {
  type: "LitigationDisposed";
  data: {
    caseNumber: string;
    outcome: "settled" | "dismissed" | "withdrawn" | "decreed-for-plaintiff" | "decreed-for-defendant";
  };
}

/** RERA registration status changed (newly registered, lapsed, renewed, cancelled). */
export interface ReraStatusChangedEvent extends PropertyEventBase {
  type: "ReraStatusChanged";
  data: {
    registrationNumber: string;
    status: "active" | "expired" | "cancelled" | "suspended" | "completed";
    validUntil?: Date;
  };
}

/** A regulatory approval issued (OC, CC, building plan sanction, fire, environmental). */
export interface ApprovalIssuedEvent extends PropertyEventBase {
  type: "ApprovalIssued";
  data: {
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
  };
}

/** An issued approval revoked (OC withdrawn, plan sanction cancelled, etc.). */
export interface ApprovalRevokedEvent extends PropertyEventBase {
  type: "ApprovalRevoked";
  data: {
    referenceNumber: string;
    reason: string;
  };
}

/**
 * Discriminated union of every event type we emit.
 *
 * Adding a new event type requires:
 *   1. A new interface above with `type: "..."` as the discriminant.
 *   2. A new arm in this union.
 *   3. A new arm in any projection that derives state from the event stream.
 *      The TypeScript compiler will tell you where.
 */
export type PropertyEvent =
  | EncumbranceAddedEvent
  | EncumbranceReleasedEvent
  | OwnershipTransferredEvent
  | LitigationFiledEvent
  | LitigationDisposedEvent
  | ReraStatusChangedEvent
  | ApprovalIssuedEvent
  | ApprovalRevokedEvent;

/** All event type names, useful for switch exhaustiveness checks and indexing. */
export type PropertyEventType = PropertyEvent["type"];
