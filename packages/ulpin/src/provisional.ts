import type { StateCode, Ulpin } from "@propertyledger/core";
import {
  CANONICAL_BODY_LENGTH,
  PROVISIONAL_ALPHABET,
  PROVISIONAL_PREFIX,
} from "./format.js";

/**
 * Provisional ULPIN generation.
 *
 * Provisional ULPINs are issued by PropertyLedger for properties whose state
 * registry has not yet assigned a canonical ULPIN. They follow the same
 * 14-character body length as canonical IDs but are prefixed with `PL-` and
 * use the Crockford base32 alphabet (no I, L, O, U) for body characters.
 *
 * Generation strategy:
 *   1. Encode the state code as the first two body characters. Lets us
 *      partition provisional IDs by state without parsing.
 *   2. Fill the remaining 12 characters with cryptographically random base32
 *      symbols (60 bits of entropy → ~1.2 × 10^18 possibilities per state).
 *   3. Collision detection happens at the storage layer — `properties.ulpin`
 *      has a unique constraint, so a duplicate insert fails fast and the
 *      caller retries.
 *
 * We do NOT derive provisional IDs from input data (e.g. by hashing
 * khata + survey number). That would leak the existence of a property to
 * anyone who can guess the inputs, and it makes the ID unstable if the input
 * normalisation changes. Random + collision-detection is the right shape.
 */

/**
 * Source of randomness for provisional generation. Defaults to Web Crypto
 * (`globalThis.crypto.getRandomValues`), which is available natively in
 * Node ≥ 20 and every browser. Tests can inject a deterministic source.
 */
export interface RandomSource {
  /** Fills the buffer with random bytes. */
  fill(into: Uint8Array): void;
}

const webCryptoRandomSource: RandomSource = {
  fill(into) {
    globalThis.crypto.getRandomValues(into);
  },
};

export interface GenerateProvisionalUlpinInput {
  /**
   * State the property sits in. The two characters of the state code become
   * the first two characters of the provisional body, so partitioning by
   * state is a prefix scan.
   */
  stateCode: StateCode;
  /** Override the entropy source. Production callers should not pass this. */
  random?: RandomSource;
}

/**
 * Generate a fresh provisional ULPIN.
 *
 * Returns a fully normalized `PL-`-prefixed identifier of the form
 * `PL-<stateCode><12 base32 chars>`.
 */
export function generateProvisionalUlpin(input: GenerateProvisionalUlpinInput): Ulpin {
  const random = input.random ?? webCryptoRandomSource;
  const bodyTail = randomBase32String(CANONICAL_BODY_LENGTH - 2, random);
  return `${PROVISIONAL_PREFIX}${input.stateCode}${bodyTail}`;
}

/**
 * Internal: produce `length` characters drawn uniformly from the Crockford
 * base32 alphabet.
 *
 * We over-sample by ~50% to account for the rejection-sampling step that keeps
 * the distribution uniform. With 32 alphabet symbols and 256 possible byte
 * values, accepting bytes < 224 (8 multiples of 32) and rejecting the rest
 * gives a uniform distribution. Over-sampling avoids a second syscall in the
 * common case.
 */
function randomBase32String(length: number, random: RandomSource): string {
  if (length <= 0) return "";

  const alphabet = PROVISIONAL_ALPHABET;
  const acceptThreshold = 224; // 7 × 32 = 224. Bytes ≥ 224 are rejected.
  const out: string[] = [];
  // Re-fill in a loop until we have enough accepted bytes.
  while (out.length < length) {
    const buf = new Uint8Array(Math.ceil((length - out.length) * 1.5));
    random.fill(buf);
    for (const byte of buf) {
      if (byte >= acceptThreshold) continue;
      const symbol = alphabet[byte % 32];
      // Defensive: alphabet length is 32 and symbol must always be defined here.
      // The TypeScript type is `string | undefined` because of `noUncheckedIndexedAccess`.
      if (symbol === undefined) continue;
      out.push(symbol);
      if (out.length === length) break;
    }
  }
  return out.join("");
}
