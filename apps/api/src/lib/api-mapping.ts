import type {
  CertificateContent,
  CertificateEnvelope,
  SignedCertificate,
} from "@propertyledger/core";
import { bytesToHex, toIsoUtc } from "./serialize.js";
import type {
  AuditSummary,
  SignedCertificateResponse,
} from "./schemas.js";
import type { AuditState } from "./store.js";

/**
 * Domain ↔ wire mapping.
 *
 * Every translation between an internal type and an HTTP response goes
 * through here. Route handlers never serialize domain objects directly —
 * that way Date, Uint8Array, and field-naming conventions are applied in
 * exactly one place.
 */

export function auditStateToSummary(audit: AuditState): AuditSummary {
  return {
    auditId: audit.auditId,
    status: audit.status,
    property: audit.property,
    projectName: audit.projectName,
    developerName: audit.developerName,
    methodologyVersion: audit.methodologyVersion,
    createdAt: toIsoUtc(audit.createdAt),
    ...(audit.publishedAt !== undefined ? { publishedAt: toIsoUtc(audit.publishedAt) } : {}),
    ...(audit.certificateId !== undefined ? { certificateId: audit.certificateId } : {}),
    ...(audit.trustScore !== undefined ? { trustScore: audit.trustScore } : {}),
    ...(audit.grade !== undefined ? { grade: audit.grade } : {}),
  };
}

export function signedCertificateToResponse(signed: SignedCertificate): SignedCertificateResponse {
  return {
    content: contentToWire(signed.content),
    envelope: envelopeToWire(signed.envelope),
  };
}

function contentToWire(c: CertificateContent): SignedCertificateResponse["content"] {
  return {
    certificateId: c.certificateId,
    ulpin: c.ulpin,
    projectName: c.projectName,
    developerName: c.developerName,
    trustScore: c.trustScore,
    grade: c.grade,
    methodologyVersion: c.methodologyVersion,
    issuedAt: toIsoUtc(c.issuedAt),
    validUntil: toIsoUtc(c.validUntil),
  };
}

function envelopeToWire(e: CertificateEnvelope): SignedCertificateResponse["envelope"] {
  return {
    contentHash: bytesToHex(e.contentHash),
    signature: bytesToHex(e.signature),
    issuerPublicKey: bytesToHex(e.issuerPublicKey),
    issuerKeyId: e.issuerKeyId,
    signedAt: toIsoUtc(e.signedAt),
  };
}

