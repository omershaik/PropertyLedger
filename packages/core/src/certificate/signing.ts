import { secp256k1 } from "@noble/curves/secp256k1";
import { canonicalizeToBytes } from "./canonical.js";
import { hashCertificateContent } from "./hashing.js";
import {
  CertificateVerificationError,
  InvalidCertificateError,
  type CertificateContent,
  type CertificateEnvelope,
  type SignedCertificate,
} from "./types.js";

/**
 * ECDSA secp256k1 signing for PropertyLedger certificates.
 *
 * Why secp256k1: same curve EVM uses. The same key that signs certificates
 * off-chain can later sign on-chain transactions, with no key migration.
 *
 * Why @noble/curves: pure JS, audited, used by viem and ethers under the
 * hood. Zero native bindings means deterministic behaviour across platforms.
 *
 * Architectural rules:
 *   - The issuer is an INTERFACE, not a concrete object. Production uses a
 *     hardware-wallet-backed signer; tests use the in-memory signer below.
 *   - Private keys never leave the signer. The interface only exposes
 *     `sign(hash) → signature` and `publicKey`.
 *   - Every signature carries the issuer's `keyId` so verifiers can look up
 *     the public key in the published key registry. Key rotation never
 *     invalidates prior certificates.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Issuer interface
// ─────────────────────────────────────────────────────────────────────────────

export interface CertificateIssuer {
  /** Stable identifier for this key, e.g. "pl-issuer-2026-q2". */
  readonly keyId: string;
  /** Compressed secp256k1 public key (33 bytes). */
  readonly publicKey: Uint8Array;
  /** Sign a 32-byte digest. Returns 64-byte (r || s) signature. */
  sign(digest: Uint8Array): Promise<Uint8Array>;
}

// ─────────────────────────────────────────────────────────────────────────────
// In-memory issuer (tests + local dev only)
// ─────────────────────────────────────────────────────────────────────────────

export interface InMemoryIssuerOptions {
  keyId: string;
  /** 32-byte secp256k1 private key. */
  privateKey: Uint8Array;
}

/**
 * In-memory issuer. NEVER use for production — the private key sits in
 * application memory. Production issuers are hardware-wallet-backed (Ledger,
 * AWS KMS, GCP KMS) and implement the same `CertificateIssuer` interface.
 */
export class InMemoryIssuer implements CertificateIssuer {
  public readonly keyId: string;
  public readonly publicKey: Uint8Array;
  readonly #privateKey: Uint8Array;

  public constructor(options: InMemoryIssuerOptions) {
    if (options.privateKey.length !== 32) {
      throw new InvalidCertificateError(
        `private key must be 32 bytes, got ${String(options.privateKey.length)}`,
      );
    }
    if (!secp256k1.utils.isValidPrivateKey(options.privateKey)) {
      throw new InvalidCertificateError("private key is not a valid secp256k1 scalar");
    }
    this.keyId = options.keyId;
    this.#privateKey = options.privateKey;
    // Compressed public key, 33 bytes.
    this.publicKey = secp256k1.getPublicKey(options.privateKey, true);
  }

  public async sign(digest: Uint8Array): Promise<Uint8Array> {
    if (digest.length !== 32) {
      throw new InvalidCertificateError(
        `signing digest must be 32 bytes, got ${String(digest.length)}`,
      );
    }
    // Deterministic ECDSA per RFC 6979 — signing the same digest twice with
    // the same key produces the same signature. Required for golden tests
    // and for pipeline idempotency on retry.
    const sig = secp256k1.sign(digest, this.#privateKey, { lowS: true });
    return sig.toCompactRawBytes();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Sign + verify
// ─────────────────────────────────────────────────────────────────────────────

export interface SignCertificateOptions {
  /** Override the `signedAt` timestamp. Production callers should not pass this. */
  signedAt?: Date;
}

/** Sign a certificate's content and return the full `SignedCertificate`. */
export async function signCertificate(
  content: CertificateContent,
  issuer: CertificateIssuer,
  options: SignCertificateOptions = {},
): Promise<SignedCertificate> {
  const contentHash = hashCertificateContent(content);
  const signature = await issuer.sign(contentHash);
  const envelope: CertificateEnvelope = {
    contentHash,
    signature,
    issuerPublicKey: issuer.publicKey,
    issuerKeyId: issuer.keyId,
    signedAt: options.signedAt ?? new Date(),
  };
  return { content, envelope };
}

/**
 * Verify a signed certificate. Returns true if every check passes; throws
 * `CertificateVerificationError` with a precise reason if any check fails.
 *
 * Checks performed:
 *   1. The envelope's `contentHash` matches SHA-256(canonical(content)).
 *      Catches any tampering with the content after signing.
 *   2. The signature is a valid ECDSA secp256k1 signature over
 *      `contentHash` from the envelope's `issuerPublicKey`.
 *   3. (Optional) `issuerPublicKey` matches `expectedPublicKey` if the
 *      caller pinned a key. Use this when verifying against your trusted
 *      key registry.
 */
export interface VerifyCertificateOptions {
  /** If passed, the certificate's issuerPublicKey must equal this byte-for-byte. */
  expectedPublicKey?: Uint8Array;
}

export function verifyCertificate(
  signed: SignedCertificate,
  options: VerifyCertificateOptions = {},
): true {
  const { content, envelope } = signed;

  const recomputed = hashCertificateContent(content);
  if (!bytesEqual(recomputed, envelope.contentHash)) {
    throw new CertificateVerificationError(
      "content hash mismatch — certificate content was modified after signing",
    );
  }

  if (envelope.signature.length !== 64) {
    throw new CertificateVerificationError(
      `signature must be 64 bytes (r || s), got ${String(envelope.signature.length)}`,
    );
  }

  const ok = secp256k1.verify(envelope.signature, envelope.contentHash, envelope.issuerPublicKey, {
    lowS: true,
  });
  if (!ok) {
    throw new CertificateVerificationError(
      "ECDSA signature does not verify against the embedded public key",
    );
  }

  if (options.expectedPublicKey !== undefined) {
    if (!bytesEqual(envelope.issuerPublicKey, options.expectedPublicKey)) {
      throw new CertificateVerificationError(
        "issuerPublicKey does not match expectedPublicKey — wrong issuer key",
      );
    }
  }

  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// Test helpers — re-exported so callers don't need to import @noble directly.
// ─────────────────────────────────────────────────────────────────────────────

/** Re-canonicalize for callers who want the bytes (e.g. tests). */
export function canonicalContentBytes(content: CertificateContent): Uint8Array {
  return canonicalizeToBytes(content);
}

// ─────────────────────────────────────────────────────────────────────────────
// Internals
// ─────────────────────────────────────────────────────────────────────────────

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}
