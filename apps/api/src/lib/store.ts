import type { PropertyRecord, SignedCertificate } from "@propertyledger/core";
import type { ManualDataSource } from "@propertyledger/data-sources";

/**
 * In-memory store for the API. All state is lost on process restart — fine
 * for the MVP-without-DB phase. The shape is designed to be replaced by a
 * Drizzle-backed implementation without changing route handlers.
 */

export type AuditStatus = "draft" | "data-submitted" | "published";

export interface AuditState {
  auditId: string;
  status: AuditStatus;
  property: PropertyRecord;
  projectName: string;
  developerName: string;
  methodologyVersion: string;
  /** Pre-populated when the audit is created; lawyers add records via PUT /data. */
  source: ManualDataSource;
  createdAt: Date;
  publishedAt?: Date;
  certificateId?: string;
  signedCertificate?: SignedCertificate;
  trustScore?: number;
  grade?: "A" | "B" | "C" | "D";
}

export interface ApiStore {
  putAudit(state: AuditState): void;
  getAudit(auditId: string): AuditState | undefined;
  /** Lookup published certificate by its public id (e.g. PLG-KA-2026-000567). */
  getCertificate(certificateId: string): SignedCertificate | undefined;
}

export class InMemoryApiStore implements ApiStore {
  readonly #audits = new Map<string, AuditState>();
  readonly #certificatesById = new Map<string, SignedCertificate>();

  public putAudit(state: AuditState): void {
    this.#audits.set(state.auditId, state);
    if (state.status === "published" && state.signedCertificate !== undefined) {
      this.#certificatesById.set(state.signedCertificate.content.certificateId, state.signedCertificate);
    }
  }

  public getAudit(auditId: string): AuditState | undefined {
    return this.#audits.get(auditId);
  }

  public getCertificate(certificateId: string): SignedCertificate | undefined {
    return this.#certificatesById.get(certificateId);
  }
}
