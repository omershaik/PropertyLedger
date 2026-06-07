import { describe, expect, it } from "vitest";
import {
  CANONICAL_BODY_LENGTH,
  InvalidUlpinError,
  PROVISIONAL_PREFIX,
  extractStateCode,
  extractSupportedStateCode,
  formatUlpin,
  isCanonicalUlpin,
  isProvisionalUlpin,
  isValidUlpin,
  normalizeUlpin,
  parseUlpin,
} from "./format.js";

// Reference fixtures — exactly 14 chars in the body, regardless of variant.
//
//   Canonical:    KA + 12 alphanumeric = 14 chars total
//   Provisional:  PL- + 14 chars from Crockford base32

const CANONICAL_BODY = "KA29012345678X"; // 14 chars: K-A-2-9-0-1-2-3-4-5-6-7-8-X
const CANONICAL_DISPLAY = "KA-29-01-2345678X"; // segments [0,2)[2,4)[4,6)[6,14) = "KA"-"29"-"01"-"2345678X"

const PROVISIONAL_BODY = "K1A2B3C4D5E6F7"; // 14 Crockford-base32 chars
const PROVISIONAL_NORM = `${PROVISIONAL_PREFIX}${PROVISIONAL_BODY}`;
const PROVISIONAL_DISPLAY = `${PROVISIONAL_PREFIX}K1-A2-B3-C4D5E6F7`;

describe("parseUlpin — canonical", () => {
  it("parses with no hyphens", () => {
    const r = parseUlpin(CANONICAL_BODY);
    expect(r.kind).toBe("canonical");
    expect(r.normalized).toBe(CANONICAL_BODY);
    expect(r.normalized).toHaveLength(CANONICAL_BODY_LENGTH);
    expect(r.stateCode).toBe("KA");
  });

  it("parses with hyphens", () => {
    const r = parseUlpin(CANONICAL_DISPLAY);
    expect(r.kind).toBe("canonical");
    expect(r.normalized).toBe(CANONICAL_BODY);
  });

  it("normalizes lowercase", () => {
    expect(parseUlpin(CANONICAL_BODY.toLowerCase()).normalized).toBe(CANONICAL_BODY);
  });

  it("trims whitespace", () => {
    expect(parseUlpin(`  ${CANONICAL_BODY}  `).normalized).toBe(CANONICAL_BODY);
  });
});

describe("parseUlpin — provisional", () => {
  it("parses with no inner hyphens", () => {
    const r = parseUlpin(PROVISIONAL_NORM);
    expect(r.kind).toBe("provisional");
    expect(r.normalized).toBe(PROVISIONAL_NORM);
    expect(r.stateCode).toBe("K1");
  });

  it("parses with inner hyphens", () => {
    const r = parseUlpin(PROVISIONAL_DISPLAY);
    expect(r.kind).toBe("provisional");
    expect(r.normalized).toBe(PROVISIONAL_NORM);
  });

  it("normalizes lowercase prefix and body", () => {
    expect(parseUlpin(PROVISIONAL_NORM.toLowerCase()).normalized).toBe(PROVISIONAL_NORM);
  });
});

describe("parseUlpin — failures", () => {
  it("rejects empty input", () => {
    expect(() => parseUlpin("")).toThrow(InvalidUlpinError);
  });

  it("rejects too-short canonical bodies", () => {
    expect(() => parseUlpin("KA29010234")).toThrow(/14 characters/);
  });

  it("rejects too-long canonical bodies", () => {
    expect(() => parseUlpin("KA290102345678901234")).toThrow(/14 characters/);
  });

  it("rejects non-alphanumeric canonical bodies", () => {
    // Exactly 14 chars so the length check passes and the alphabet check fires.
    expect(() => parseUlpin("KA29010234*78X")).toThrow(/uppercase alphanumeric/);
  });

  it("rejects provisional bodies with characters outside Crockford base32", () => {
    // 'I' is excluded from Crockford base32 — including it must fail.
    expect(() => parseUlpin("PL-IJKLMNOPQRSTUV")).toThrow(/Crockford/);
  });

  it("rejects provisional bodies with 'O' (excluded from Crockford)", () => {
    expect(() => parseUlpin("PL-K1A2B3C4D5E6O7")).toThrow(/Crockford/);
  });

  it("rejects provisional bodies of wrong length", () => {
    expect(() => parseUlpin("PL-K1A2B3")).toThrow(/14 characters/);
  });
});

describe("predicates", () => {
  it("isValidUlpin: true for canonical and provisional", () => {
    expect(isValidUlpin(CANONICAL_BODY)).toBe(true);
    expect(isValidUlpin(PROVISIONAL_NORM)).toBe(true);
  });

  it("isValidUlpin: false for garbage", () => {
    expect(isValidUlpin("not a ulpin")).toBe(false);
    expect(isValidUlpin("")).toBe(false);
    expect(isValidUlpin(undefined)).toBe(false);
    expect(isValidUlpin(123)).toBe(false);
    expect(isValidUlpin({ ulpin: CANONICAL_BODY })).toBe(false);
  });

  it("isCanonicalUlpin: only canonical wins", () => {
    expect(isCanonicalUlpin(CANONICAL_BODY)).toBe(true);
    expect(isCanonicalUlpin(PROVISIONAL_NORM)).toBe(false);
    expect(isCanonicalUlpin("garbage")).toBe(false);
  });

  it("isProvisionalUlpin: only provisional wins", () => {
    expect(isProvisionalUlpin(PROVISIONAL_NORM)).toBe(true);
    expect(isProvisionalUlpin(CANONICAL_BODY)).toBe(false);
    expect(isProvisionalUlpin("garbage")).toBe(false);
  });
});

describe("normalizeUlpin", () => {
  it("strips hyphens and uppercases canonical", () => {
    expect(normalizeUlpin(CANONICAL_DISPLAY.toLowerCase())).toBe(CANONICAL_BODY);
  });

  it("idempotent on already-normalized canonical", () => {
    expect(normalizeUlpin(CANONICAL_BODY)).toBe(CANONICAL_BODY);
  });

  it("preserves provisional prefix and uppercases", () => {
    expect(normalizeUlpin(PROVISIONAL_DISPLAY.toLowerCase())).toBe(PROVISIONAL_NORM);
  });
});

describe("formatUlpin", () => {
  it("inserts hyphens at conventional positions for canonical", () => {
    expect(formatUlpin(CANONICAL_BODY)).toBe(CANONICAL_DISPLAY);
  });

  it("inserts hyphens for provisional and keeps PL- prefix", () => {
    expect(formatUlpin(PROVISIONAL_NORM)).toBe(PROVISIONAL_DISPLAY);
  });

  it("formatUlpin ∘ normalizeUlpin is stable for canonical", () => {
    expect(formatUlpin(normalizeUlpin(CANONICAL_DISPLAY))).toBe(CANONICAL_DISPLAY);
  });

  it("formatUlpin ∘ normalizeUlpin is stable for provisional", () => {
    expect(formatUlpin(normalizeUlpin(PROVISIONAL_DISPLAY))).toBe(PROVISIONAL_DISPLAY);
  });
});

describe("extractStateCode", () => {
  it("returns the first two chars uppercased for canonical", () => {
    expect(extractStateCode(CANONICAL_BODY.toLowerCase())).toBe("KA");
  });

  it("returns the first two chars of the body for provisional", () => {
    expect(extractStateCode(PROVISIONAL_NORM)).toBe("K1");
  });

  it("extractSupportedStateCode passes when in set", () => {
    expect(extractSupportedStateCode(CANONICAL_BODY, new Set(["KA"]))).toBe("KA");
  });

  it("extractSupportedStateCode rejects when out of set", () => {
    expect(() => extractSupportedStateCode(PROVISIONAL_NORM, new Set(["KA"]))).toThrow(
      /not in the supported set/,
    );
  });
});
