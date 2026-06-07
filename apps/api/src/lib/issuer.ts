import { InMemoryIssuer, type CertificateIssuer } from "@propertyledger/core";

/**
 * Dev issuer factory.
 *
 * Production swaps this for a hardware-wallet- or KMS-backed implementation
 * of `CertificateIssuer` — same interface, never-leaves-secure-enclave key.
 *
 * In dev: a fresh random secp256k1 private key is generated each boot. The
 * public key + key id are logged so a developer can verify certificates
 * issued during the session. The private key never persists to disk.
 *
 * In tests: a fixed deterministic key is used so golden assertions hold.
 */

export interface DevIssuerOptions {
  keyId?: string;
  /** Inject a 32-byte private key for tests. Production callers should never set this. */
  privateKey?: Uint8Array;
}

export function createDevIssuer(options: DevIssuerOptions = {}): CertificateIssuer {
  const privateKey = options.privateKey ?? generateRandomPrivateKey();
  const keyId = options.keyId ?? `pl-dev-${nowIsoSlug()}`;
  return new InMemoryIssuer({ keyId, privateKey });
}

function generateRandomPrivateKey(): Uint8Array {
  // secp256k1 private keys are 32 bytes drawn from [1, n-1]. The crypto API
  // returns uniform bytes; the ~2^-128 chance of an out-of-range value is
  // rejected by the InMemoryIssuer constructor (which calls
  // `secp256k1.utils.isValidPrivateKey`). In the astronomically unlikely
  // event of a rejected draw, this loop simply retries.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const buf = new Uint8Array(32);
    globalThis.crypto.getRandomValues(buf);
    try {
      // Construct an issuer just to validate the key — discard the instance.
      const probe = new InMemoryIssuer({ keyId: "probe", privateKey: buf });
      void probe;
      return buf;
    } catch {
      continue;
    }
  }
}

function nowIsoSlug(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}
