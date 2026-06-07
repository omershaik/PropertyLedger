import { describe, expect, it } from "vitest";
import { canonicalize, canonicalizeToBytes } from "./canonical.js";
import { InvalidCertificateError } from "./types.js";

describe("canonicalize — primitives", () => {
  it("encodes null", () => {
    expect(canonicalize(null)).toBe("null");
  });

  it("encodes booleans", () => {
    expect(canonicalize(true)).toBe("true");
    expect(canonicalize(false)).toBe("false");
  });

  it("encodes finite numbers", () => {
    expect(canonicalize(0)).toBe("0");
    expect(canonicalize(-1)).toBe("-1");
    expect(canonicalize(3.14)).toBe("3.14");
    expect(canonicalize(1000)).toBe("1000");
  });

  it("rejects non-finite numbers", () => {
    expect(() => canonicalize(NaN)).toThrow(InvalidCertificateError);
    expect(() => canonicalize(Infinity)).toThrow(/non-finite/);
    expect(() => canonicalize(-Infinity)).toThrow(/non-finite/);
  });

  it("encodes strings with JSON quoting", () => {
    expect(canonicalize("hello")).toBe('"hello"');
    expect(canonicalize("with\"quote")).toBe('"with\\"quote"');
    expect(canonicalize("ünicode")).toBe('"ünicode"');
  });

  it("encodes bigint as a decimal string", () => {
    expect(canonicalize(0n)).toBe('"0"');
    expect(canonicalize(123456789012345678901234567890n)).toBe('"123456789012345678901234567890"');
  });

  it("rejects undefined at the top level", () => {
    expect(() => canonicalize(undefined)).toThrow(/undefined/);
  });

  it("rejects functions and symbols", () => {
    expect(() => canonicalize(() => 0)).toThrow(/function/);
    expect(() => canonicalize(Symbol("x"))).toThrow(/symbol/);
  });
});

describe("canonicalize — objects", () => {
  it("sorts keys lexicographically", () => {
    const a = canonicalize({ b: 1, a: 2, c: 3 });
    const b = canonicalize({ c: 3, a: 2, b: 1 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":2,"b":1,"c":3}');
  });

  it("drops fields with undefined values", () => {
    expect(canonicalize({ a: 1, b: undefined, c: 3 })).toBe('{"a":1,"c":3}');
  });

  it("preserves explicit nulls", () => {
    expect(canonicalize({ a: null })).toBe('{"a":null}');
  });

  it("preserves array order", () => {
    expect(canonicalize([3, 1, 2])).toBe("[3,1,2]");
  });

  it("recursively canonicalizes nested objects", () => {
    const out = canonicalize({ outer: { z: 1, a: 2 }, list: [{ b: 1, a: 2 }] });
    expect(out).toBe('{"list":[{"a":2,"b":1}],"outer":{"a":2,"z":1}}');
  });

  it("rejects cycles", () => {
    const obj: Record<string, unknown> = { a: 1 };
    obj["self"] = obj;
    expect(() => canonicalize(obj)).toThrow(/cycle/);
  });
});

describe("canonicalize — Date and Uint8Array", () => {
  it("encodes Date as ISO-8601 UTC with milliseconds", () => {
    const d = new Date(Date.UTC(2026, 5, 4, 14, 23, 0, 567)); // 2026-06-04T14:23:00.567Z
    expect(canonicalize(d)).toBe('"2026-06-04T14:23:00.567Z"');
  });

  it("rejects invalid Date", () => {
    expect(() => canonicalize(new Date("not a date"))).toThrow(/invalid Date/);
  });

  it("encodes Uint8Array as lowercase hex", () => {
    const bytes = new Uint8Array([0xab, 0xcd, 0x00, 0xff]);
    expect(canonicalize(bytes)).toBe('"abcd00ff"');
  });

  it("encodes empty Uint8Array as empty string", () => {
    expect(canonicalize(new Uint8Array(0))).toBe('""');
  });
});

describe("canonicalize — determinism (the load-bearing invariant)", () => {
  it("byte-identical output for two equivalent objects with shuffled keys", () => {
    const left = {
      certificateId: "PLG-KA-2026-000567",
      ulpin: "KA29010234567X",
      trustScore: 887,
      issuedAt: new Date(Date.UTC(2026, 5, 4, 14, 23)),
      developerName: "VIRSA Developments",
      contentHash: new Uint8Array([0x12, 0x34]),
    };
    const right = {
      contentHash: new Uint8Array([0x12, 0x34]),
      developerName: "VIRSA Developments",
      issuedAt: new Date(Date.UTC(2026, 5, 4, 14, 23)),
      trustScore: 887,
      ulpin: "KA29010234567X",
      certificateId: "PLG-KA-2026-000567",
    };
    expect(canonicalize(left)).toBe(canonicalize(right));
  });

  it("a single bit-flip in any value changes the output", () => {
    const baseObj = { score: 887 };
    const tweaked = { score: 888 };
    expect(canonicalize(baseObj)).not.toBe(canonicalize(tweaked));
  });

  it("canonicalizeToBytes is a UTF-8 encoding of canonicalize", () => {
    const value = { greeting: "héllo", count: 3 };
    const bytes = canonicalizeToBytes(value);
    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toBe(canonicalize(value));
  });
});

describe("canonicalize — golden vectors", () => {
  // Lock the encoding for known fixtures. Any change here is a methodology bump.
  it("matches the locked encoding for an example certificate", () => {
    const cert = {
      certificateId: "PLG-KA-2026-000567",
      developerName: "VIRSA Developments",
      grade: "A",
      issuedAt: new Date(Date.UTC(2026, 5, 4, 14, 23, 0, 0)),
      methodologyVersion: "v1.0",
      projectName: "Orion Raga",
      trustScore: 887,
      ulpin: "KA29010234567X",
      validUntil: new Date(Date.UTC(2027, 5, 4, 14, 23, 0, 0)),
    };
    expect(canonicalize(cert)).toBe(
      '{"certificateId":"PLG-KA-2026-000567","developerName":"VIRSA Developments","grade":"A","issuedAt":"2026-06-04T14:23:00.000Z","methodologyVersion":"v1.0","projectName":"Orion Raga","trustScore":887,"ulpin":"KA29010234567X","validUntil":"2027-06-04T14:23:00.000Z"}',
    );
  });
});
