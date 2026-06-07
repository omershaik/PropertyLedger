import { sha256 } from "@noble/hashes/sha2";
import { canonicalizeToBytes } from "./canonical.js";
import type { CertificateContent } from "./types.js";

/**
 * SHA-256 over the canonical JSON encoding of a certificate.
 *
 * This is the bytes that get signed by the issuer key and anchored on Polygon.
 * A single change anywhere — an extra space, a different field order, a date
 * with wrong precision — produces a different hash, which means a different
 * certificate.
 *
 * @noble/hashes is the same SHA-256 implementation viem and ethers use
 * internally. Pure JS, no native bindings, runs identically on Node and in
 * the browser.
 */
export function hashCertificateContent(content: CertificateContent): Uint8Array {
  return sha256(canonicalizeToBytes(content));
}

/** Convenience: hash arbitrary canonicalizable values (used in tests). */
export function hashCanonical(value: unknown): Uint8Array {
  return sha256(canonicalizeToBytes(value));
}

/** Format a hash as `0x`-prefixed lowercase hex. Used at API boundaries. */
export function hashToHex(bytes: Uint8Array): string {
  let out = "0x";
  for (const b of bytes) {
    out += (b >>> 4).toString(16);
    out += (b & 0xf).toString(16);
  }
  return out;
}
