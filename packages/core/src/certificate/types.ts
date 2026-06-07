import type { TrustScoreGrade } from "../audit/index.js";
import type { Ulpin } from "../property/index.js";

/**
 * Certificate types — the cryptographic contract for "PropertyLedger said this".
 *
 * The flow:
 *   1. An audit completes and produces a Trust Score.
 *   2. We assemble a `CertificateContent` (the human-meaningful payload).
 *   3. We canonicalize that content to deterministic JSON, hash it (SHA-256),
 *      and sign the hash with PropertyLedger's issuer key (ECDSA secp256k1).
 *   4. The result is an `IssuedCertificate` — content + envelope (hash, sig,
 *      key id, version, on-chain anchor). The envelope makes the certificate
 *      self-verifying without trusting PropertyLedger's API.
 *
 * The on-chain layer (CertificateRegistry.sol) anchors the hash + key
 * identifiers; the full content lives off-chain (S3 + Avalanche subnet).
 *
 * Architectural rules (CLAUDE.md, Architectural Principle 4):
 *   - Certificates are NEVER modified once issued. Corrections issue a new
 *     certificate that supersedes the old one. The old hash stays on-chain.
 *   - Canonical JSON is the source of truth for the hash. Any change to the
 *     encoder is a methodology-version bump.
 *   - The signing key is rotated annually and on suspected compromise. Each
 *     certificate records the key id + version that signed it so verification
 *     stays correct after rotation.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Content (what the certificate asserts)
// ─────────────────────────────────────────────────────────────────────────────

/** Human-meaningful payload of the certificate. The thing that gets signed. */
export interface CertificateContent {
  /**
   * Deterministic certificate identifier, e.g. `PLG-KA-2026-000567`.
   * Format: `PLG-<state>-<year>-<6-digit-sequence>`.
   * The id is generated server-side and must be unique forever.
   */
  certificateId: string;

  /** Property this certificate concerns. Canonical or provisional ULPIN. */
  ulpin: Ulpin;

  /**
   * Display name of the project (e.g. "Orion Raga"). Surfaced on the public
   * verification page; not a primary key.
   */
  projectName: string;

  /** Display name of the developer (e.g. "VIRSA Developments"). */
  developerName: string;

  /** 0–1000, integer. Same as the `audits.trust_score` column. */
  trustScore: number;

  /** Letter grade derived from the score band. */
  grade: TrustScoreGrade;

  /** Methodology version that produced the score, e.g. "v1.0". */
  methodologyVersion: string;

  /** When the audit was published. Encoded as ISO-8601 UTC with milliseconds. */
  issuedAt: Date;

  /**
   * Validity window. Per CLAUDE.md certificates are valid for 12 months.
   * Recertification cycle starts at month 11.
   */
  validUntil: Date;
}

// ─────────────────────────────────────────────────────────────────────────────
// Envelope (the cryptographic + on-chain layer)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Cryptographic envelope. Wraps a `CertificateContent` with everything needed
 * to verify it without touching PropertyLedger's API.
 *
 * Signature scheme: ECDSA over secp256k1, signing SHA-256(canonicalJSON(content)).
 * Same curve EVM uses, so the same key can sign Polygon transactions later.
 */
export interface CertificateEnvelope {
  /** SHA-256 of the canonical JSON encoding of the certificate content. */
  contentHash: Uint8Array;

  /**
   * ECDSA secp256k1 signature over `contentHash`. 64 bytes (r || s).
   * Verifies against `issuerPublicKey`.
   */
  signature: Uint8Array;

  /**
   * Compressed secp256k1 public key of the issuer. 33 bytes.
   * Stored alongside the signature so verifiers don't need an out-of-band
   * key lookup. The trust anchor is `issuerKeyId` (which key) + the public-
   * key registry PropertyLedger publishes.
   */
  issuerPublicKey: Uint8Array;

  /**
   * Stable identifier for the issuer key, e.g. "pl-issuer-2026-q2". Lets us
   * rotate keys without invalidating prior certificates — verifiers look up
   * the public key for this id in the published key registry.
   */
  issuerKeyId: string;

  /** When the certificate was signed. Encoded UTC ISO-8601 with ms. */
  signedAt: Date;
}

// ─────────────────────────────────────────────────────────────────────────────
// On-chain anchor (filled in once the chain write confirms)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Polygon mainnet anchor reference. Populated by the chain worker after
 * `CertificateRegistry.issueCertificate(...)` confirms.
 */
export interface CertificateAnchor {
  chain: "polygon" | "polygon-amoy";
  txHash: Uint8Array;
  blockNumber: bigint;
  /** Address of the deployed `CertificateRegistry`. */
  contractAddress: string;
  /** When the anchor confirmed (≥3 block confirmations recommended). */
  confirmedAt: Date;
}

// ─────────────────────────────────────────────────────────────────────────────
// Composed certificate
// ─────────────────────────────────────────────────────────────────────────────

/** A certificate that has been signed but not yet anchored on-chain. */
export interface SignedCertificate {
  content: CertificateContent;
  envelope: CertificateEnvelope;
}

/** A certificate that has been signed AND anchored on-chain. */
export interface IssuedCertificate extends SignedCertificate {
  anchor: CertificateAnchor;
}

// ─────────────────────────────────────────────────────────────────────────────
// Errors
// ─────────────────────────────────────────────────────────────────────────────

export class InvalidCertificateError extends Error {
  public readonly reason: string;

  public constructor(reason: string) {
    super(`Invalid certificate: ${reason}`);
    this.name = "InvalidCertificateError";
    this.reason = reason;
  }
}

export class CertificateVerificationError extends Error {
  public readonly reason: string;

  public constructor(reason: string) {
    super(`Certificate verification failed: ${reason}`);
    this.name = "CertificateVerificationError";
    this.reason = reason;
  }
}
