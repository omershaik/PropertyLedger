import { describe, expect, it } from "vitest";
import {
  CertificateVerificationError,
  InMemoryIssuer,
  InvalidCertificateError,
  hashCertificateContent,
  hashToHex,
  signCertificate,
  verifyCertificate,
  type CertificateContent,
  type SignedCertificate,
} from "./index.js";

// ─────────────────────────────────────────────────────────────────────────────
// Fixed test vectors. NEVER use these keys for anything real.
// ─────────────────────────────────────────────────────────────────────────────

/** A 32-byte private key chosen for tests only. Never deploy this anywhere. */
const TEST_PRIVATE_KEY = new Uint8Array(32).fill(0x42);

/** A second test key used to assert wrong-key rejections. */
const OTHER_PRIVATE_KEY = new Uint8Array(32).fill(0xa1);

const FIXED_DATE = new Date(Date.UTC(2026, 5, 4, 14, 23, 0, 0)); // 2026-06-04T14:23:00.000Z
const FIXED_VALID_UNTIL = new Date(Date.UTC(2027, 5, 4, 14, 23, 0, 0));
const FIXED_SIGNED_AT = new Date(Date.UTC(2026, 5, 4, 14, 23, 30, 0));

const ORION_RAGA: CertificateContent = {
  certificateId: "PLG-KA-2026-000567",
  ulpin: "KA29010234567X",
  projectName: "Orion Raga",
  developerName: "VIRSA Developments",
  trustScore: 887,
  grade: "A",
  methodologyVersion: "v1.0",
  issuedAt: FIXED_DATE,
  validUntil: FIXED_VALID_UNTIL,
};

function buildIssuer(privateKey: Uint8Array = TEST_PRIVATE_KEY): InMemoryIssuer {
  return new InMemoryIssuer({ keyId: "pl-test-issuer-2026", privateKey });
}

// ─────────────────────────────────────────────────────────────────────────────
// Hashing — golden vector
// ─────────────────────────────────────────────────────────────────────────────

describe("hashCertificateContent — golden vector", () => {
  it("produces a stable SHA-256 for the Orion Raga fixture", () => {
    // Locked. Any change to the fixture, the canonical encoder, or the
    // hashing scheme will change this value — and changing this value
    // requires a methodology version bump (CLAUDE.md, Principle 5).
    const hash = hashCertificateContent(ORION_RAGA);
    expect(hashToHex(hash)).toBe(
      "0x90f94c2380991a17b8cf354f4688f350af55f08b1de9295f131a9baad8c3345c",
    );
  });

  it("locks the test issuer's compressed public key", () => {
    // Derived from TEST_PRIVATE_KEY (32 × 0x42). Locks the @noble/curves
    // pubkey-derivation path.
    const issuer = buildIssuer();
    expect(hashToHex(issuer.publicKey)).toBe(
      "0x0324653eac434488002cc06bbfb7f10fe18991e35f9fe4302dbea6d2353dc0ab1c",
    );
  });

  it("produces a stable signature for the fixture (RFC 6979 determinism)", async () => {
    // Locks the (canonical → hash → ECDSA-sign) pipeline end-to-end. RFC 6979
    // makes ECDSA deterministic, so this signature is fixed for a fixed
    // (private key, message hash) pair.
    const issuer = buildIssuer();
    const sig = await issuer.sign(hashCertificateContent(ORION_RAGA));
    expect(hashToHex(sig)).toBe(
      "0xb513cb08f76342af6e39fb489e17d20cd8f0cd375e31e72ea5dd6646718a8ab31b615ef1acf6ae4600a8a7d9536930cfedbda62e00bfd1857eddd53c68ced1a9",
    );
  });

  it("any content change produces a different hash", () => {
    const a = hashCertificateContent(ORION_RAGA);
    const b = hashCertificateContent({ ...ORION_RAGA, trustScore: 888 });
    expect(hashToHex(a)).not.toBe(hashToHex(b));
  });

  it("is deterministic across calls", () => {
    expect(hashToHex(hashCertificateContent(ORION_RAGA))).toBe(
      hashToHex(hashCertificateContent(ORION_RAGA)),
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// InMemoryIssuer construction
// ─────────────────────────────────────────────────────────────────────────────

describe("InMemoryIssuer", () => {
  it("derives a 33-byte compressed public key", () => {
    const issuer = buildIssuer();
    expect(issuer.publicKey.length).toBe(33);
    // First byte of a compressed secp256k1 key is 0x02 or 0x03.
    expect([0x02, 0x03]).toContain(issuer.publicKey[0]);
  });

  it("rejects private keys of the wrong length", () => {
    expect(() => new InMemoryIssuer({ keyId: "x", privateKey: new Uint8Array(16) })).toThrow(
      InvalidCertificateError,
    );
  });

  it("rejects the all-zeros private key (invalid scalar)", () => {
    expect(
      () => new InMemoryIssuer({ keyId: "x", privateKey: new Uint8Array(32) }),
    ).toThrow(/not a valid secp256k1 scalar/);
  });

  it("produces deterministic signatures (RFC 6979)", async () => {
    const issuer = buildIssuer();
    const digest = hashCertificateContent(ORION_RAGA);
    const sigA = await issuer.sign(digest);
    const sigB = await issuer.sign(digest);
    expect(sigA.length).toBe(64);
    expect(sigA).toEqual(sigB);
  });

  it("rejects digests of the wrong length", async () => {
    const issuer = buildIssuer();
    await expect(issuer.sign(new Uint8Array(31))).rejects.toThrow(/32 bytes/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// signCertificate + verifyCertificate
// ─────────────────────────────────────────────────────────────────────────────

describe("signCertificate / verifyCertificate", () => {
  it("round-trips: signed certificates verify", async () => {
    const issuer = buildIssuer();
    const signed = await signCertificate(ORION_RAGA, issuer, { signedAt: FIXED_SIGNED_AT });
    expect(verifyCertificate(signed)).toBe(true);
  });

  it("envelope embeds the issuer's public key and key id", async () => {
    const issuer = buildIssuer();
    const signed = await signCertificate(ORION_RAGA, issuer, { signedAt: FIXED_SIGNED_AT });
    expect(signed.envelope.issuerKeyId).toBe("pl-test-issuer-2026");
    expect(signed.envelope.issuerPublicKey).toEqual(issuer.publicKey);
    expect(signed.envelope.signedAt).toEqual(FIXED_SIGNED_AT);
  });

  it("verification rejects tampered content (any field change)", async () => {
    const issuer = buildIssuer();
    const signed = await signCertificate(ORION_RAGA, issuer, { signedAt: FIXED_SIGNED_AT });
    const tampered: SignedCertificate = {
      ...signed,
      content: { ...signed.content, trustScore: 888 },
    };
    expect(() => verifyCertificate(tampered)).toThrow(CertificateVerificationError);
    expect(() => verifyCertificate(tampered)).toThrow(/content hash mismatch/);
  });

  it("verification rejects a tampered signature", async () => {
    const issuer = buildIssuer();
    const signed = await signCertificate(ORION_RAGA, issuer, { signedAt: FIXED_SIGNED_AT });
    const badSig = new Uint8Array(signed.envelope.signature);
    badSig[0] = (badSig[0] ?? 0) ^ 0x01;
    const tampered: SignedCertificate = {
      ...signed,
      envelope: { ...signed.envelope, signature: badSig },
    };
    expect(() => verifyCertificate(tampered)).toThrow(CertificateVerificationError);
  });

  it("verification rejects signatures of the wrong length", async () => {
    const issuer = buildIssuer();
    const signed = await signCertificate(ORION_RAGA, issuer);
    const tampered: SignedCertificate = {
      ...signed,
      envelope: { ...signed.envelope, signature: new Uint8Array(63) },
    };
    expect(() => verifyCertificate(tampered)).toThrow(/64 bytes/);
  });

  it("verification rejects the wrong issuer (signature from another key)", async () => {
    const realIssuer = buildIssuer();
    const otherIssuer = buildIssuer(OTHER_PRIVATE_KEY);
    const signed = await signCertificate(ORION_RAGA, realIssuer);
    // Swap in a different public key — signature no longer verifies.
    const tampered: SignedCertificate = {
      ...signed,
      envelope: { ...signed.envelope, issuerPublicKey: otherIssuer.publicKey },
    };
    expect(() => verifyCertificate(tampered)).toThrow(/does not verify/);
  });

  it("verification with expectedPublicKey accepts the matching key", async () => {
    const issuer = buildIssuer();
    const signed = await signCertificate(ORION_RAGA, issuer);
    expect(verifyCertificate(signed, { expectedPublicKey: issuer.publicKey })).toBe(true);
  });

  it("verification with expectedPublicKey rejects a different key", async () => {
    const issuer = buildIssuer();
    const otherIssuer = buildIssuer(OTHER_PRIVATE_KEY);
    const signed = await signCertificate(ORION_RAGA, issuer);
    expect(() =>
      verifyCertificate(signed, { expectedPublicKey: otherIssuer.publicKey }),
    ).toThrow(/wrong issuer key/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// End-to-end determinism — the load-bearing property
// ─────────────────────────────────────────────────────────────────────────────

describe("end-to-end determinism", () => {
  it("same content + same key + same signedAt → same envelope bytes", async () => {
    const issuer = buildIssuer();
    const a = await signCertificate(ORION_RAGA, issuer, { signedAt: FIXED_SIGNED_AT });
    const b = await signCertificate(ORION_RAGA, issuer, { signedAt: FIXED_SIGNED_AT });
    expect(a.envelope.contentHash).toEqual(b.envelope.contentHash);
    expect(a.envelope.signature).toEqual(b.envelope.signature);
    expect(a.envelope.issuerPublicKey).toEqual(b.envelope.issuerPublicKey);
  });
});
