import { describe, expect, it } from "vitest";
import { isProvisionalUlpin, parseUlpin, PROVISIONAL_ALPHABET } from "./format.js";
import { generateProvisionalUlpin, type RandomSource } from "./provisional.js";

describe("generateProvisionalUlpin", () => {
  it("returns a fully-normalized provisional ULPIN", () => {
    const ulpin = generateProvisionalUlpin({ stateCode: "KA" });
    expect(isProvisionalUlpin(ulpin)).toBe(true);
  });

  it("encodes the state code as the first two body characters", () => {
    const ulpin = generateProvisionalUlpin({ stateCode: "KA" });
    const parsed = parseUlpin(ulpin);
    expect(parsed.stateCode).toBe("KA");
  });

  it("only uses Crockford base32 characters in the body", () => {
    const allowed = new Set(PROVISIONAL_ALPHABET.split(""));
    for (let i = 0; i < 100; i++) {
      const ulpin = generateProvisionalUlpin({ stateCode: "KA" });
      const body = parseUlpin(ulpin).normalized.slice("PL-".length);
      // First two chars are the state code, which uses uppercase A-Z + digits.
      // Both are subsets of the Crockford base32 alphabet for "K" and "A".
      for (const ch of body) {
        expect(allowed.has(ch)).toBe(true);
      }
    }
  });

  it("produces unique ids over a meaningful sample", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      ids.add(generateProvisionalUlpin({ stateCode: "KA" }));
    }
    expect(ids.size).toBe(1000);
  });

  it("uses the injected random source when one is passed", () => {
    // A degenerate source that emits all zeros — body should be all '0's after
    // the state code prefix.
    const allZeros: RandomSource = {
      fill(into) {
        into.fill(0);
      },
    };
    const ulpin = generateProvisionalUlpin({ stateCode: "KA", random: allZeros });
    expect(ulpin).toBe("PL-KA000000000000");
  });

  it("rejects bytes ≥ 224 to keep the distribution uniform", () => {
    // A source that emits 0xFF for every byte forces the rejection-sampling
    // path to loop forever unless implemented correctly. We bound iterations
    // by detecting that the call returns at all.
    let calls = 0;
    const allFf: RandomSource = {
      fill(into) {
        calls += 1;
        into.fill(0xff);
        // After enough rejections, switch to zeros so the test terminates.
        if (calls > 5) into.fill(0);
      },
    };
    const ulpin = generateProvisionalUlpin({ stateCode: "KA", random: allFf });
    expect(ulpin).toBe("PL-KA000000000000");
    expect(calls).toBeGreaterThan(1);
  });
});
