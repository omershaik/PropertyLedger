import type { StateCode, Ulpin } from "@propertyledger/core";

/**
 * ULPIN format spec, as PropertyLedger interprets it.
 *
 * The Indian government's official ULPIN ("Bhu-Aadhaar") is 14 alphanumeric
 * characters total. CLAUDE.md describes a 14-character alphanumeric format
 * but its illustrative examples are inconsistent on length — I'm flagging the
 * ambiguity in the README of this package and going with the official 14
 * for canonical IDs. PropertyLedger-issued provisional IDs follow the same
 * 14-character body but are prefixed with `PL-` and the body uses an
 * unambiguous Crockford base32 alphabet.
 *
 *   Canonical (state-issued):  STATESEQUENCEXX           (14 alphanumeric chars)
 *                              StateCode (2) + 12 alphanumerics
 *                              Display form may insert hyphens for readability:
 *                                STATE-SEQ-NCEXX (segment lengths vary by state)
 *
 *   Provisional (PL-issued):   PL-XXXXXXXXXXXXXX
 *                              "PL-" + 14 chars from Crockford base32:
 *                                ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
 *                              No I, L, O, U.
 *
 * This module operates on raw strings and never branches on state. State-aware
 * code lives in the resolver.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

/** Total length of the canonical body, excluding any hyphens. */
export const CANONICAL_BODY_LENGTH = 14;

/** Provisional prefix, including trailing hyphen. */
export const PROVISIONAL_PREFIX = "PL-";

/** Crockford base32 alphabet — 0-9 and A-Z without I, L, O, U. */
export const PROVISIONAL_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Regex for the body of a canonical ULPIN (14 uppercase alphanumeric chars). */
const CANONICAL_BODY_RE = /^[0-9A-Z]{14}$/;

/** Regex for the body of a provisional ULPIN (14 chars from Crockford base32). */
const PROVISIONAL_BODY_RE = /^[0-9ABCDEFGHJKMNPQRSTVWXYZ]{14}$/;

/** Hyphens used as decorative separators in display form. */
const HYPHEN_RE = /-/g;

// ─────────────────────────────────────────────────────────────────────────────
// Result types
// ─────────────────────────────────────────────────────────────────────────────

export type ParsedUlpin =
  | {
      kind: "canonical";
      /** Hyphen-stripped, upper-cased canonical body. */
      normalized: string;
      /** State code derived from the first two characters. */
      stateCode: string;
    }
  | {
      kind: "provisional";
      /** `PL-` + 14-char Crockford-base32 body, upper-cased. */
      normalized: string;
      /** State code derived from the first two characters of the body, if interpretable. */
      stateCode: string;
    };

export class InvalidUlpinError extends Error {
  public readonly input: string;
  public readonly reason: string;

  public constructor(input: string, reason: string) {
    super(`Invalid ULPIN "${input}": ${reason}`);
    this.name = "InvalidUlpinError";
    this.input = input;
    this.reason = reason;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Parsing
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Parse a ULPIN string of any shape (with or without hyphens, any case).
 * Returns the normalized form and discriminant.
 *
 * Throws `InvalidUlpinError` if the string can't be parsed.
 */
export function parseUlpin(input: string): ParsedUlpin {
  if (typeof input !== "string" || input.length === 0) {
    throw new InvalidUlpinError(String(input), "empty input");
  }

  const upper = input.trim().toUpperCase();

  if (upper.startsWith(PROVISIONAL_PREFIX)) {
    const body = upper.slice(PROVISIONAL_PREFIX.length).replace(HYPHEN_RE, "");
    if (body.length !== CANONICAL_BODY_LENGTH) {
      throw new InvalidUlpinError(
        input,
        `provisional body must be ${String(CANONICAL_BODY_LENGTH)} characters (got ${String(body.length)})`,
      );
    }
    if (!PROVISIONAL_BODY_RE.test(body)) {
      throw new InvalidUlpinError(
        input,
        "provisional body contains characters outside Crockford base32 alphabet (no I, L, O, U)",
      );
    }
    return {
      kind: "provisional",
      normalized: `${PROVISIONAL_PREFIX}${body}`,
      stateCode: body.slice(0, 2),
    };
  }

  const body = upper.replace(HYPHEN_RE, "");
  if (body.length !== CANONICAL_BODY_LENGTH) {
    throw new InvalidUlpinError(
      input,
      `canonical body must be ${String(CANONICAL_BODY_LENGTH)} characters (got ${String(body.length)})`,
    );
  }
  if (!CANONICAL_BODY_RE.test(body)) {
    throw new InvalidUlpinError(input, "canonical body must be uppercase alphanumeric");
  }
  return {
    kind: "canonical",
    normalized: body,
    stateCode: body.slice(0, 2),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Predicates
// ─────────────────────────────────────────────────────────────────────────────

export function isValidUlpin(input: unknown): input is Ulpin {
  if (typeof input !== "string") return false;
  try {
    parseUlpin(input);
    return true;
  } catch {
    return false;
  }
}

export function isCanonicalUlpin(input: unknown): input is Ulpin {
  if (typeof input !== "string") return false;
  try {
    return parseUlpin(input).kind === "canonical";
  } catch {
    return false;
  }
}

export function isProvisionalUlpin(input: unknown): input is Ulpin {
  if (typeof input !== "string") return false;
  try {
    return parseUlpin(input).kind === "provisional";
  } catch {
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Normalization + display
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Strip hyphens and uppercase. Throws if the input isn't a valid ULPIN.
 *
 * The normalized form is what we store and key on. Display formatting happens
 * at the rendering boundary via `formatUlpin`.
 */
export function normalizeUlpin(input: string): Ulpin {
  return parseUlpin(input).normalized;
}

/**
 * Render a ULPIN in the conventional display form with hyphens.
 *
 * Default segmentation:
 *   Canonical:    XX-XX-XX-XXXXXXXX  (state, district, taluk, sequence)
 *   Provisional:  PL-XX-XX-XX-XXXXXXXX
 *
 * The segmentation is illustrative only — different state implementations
 * carve up the 14 characters differently. We render the same segmentation
 * uniformly so display is consistent across PropertyLedger surfaces.
 */
export function formatUlpin(input: string): string {
  const parsed = parseUlpin(input);
  const body = parsed.kind === "provisional" ? parsed.normalized.slice(PROVISIONAL_PREFIX.length) : parsed.normalized;
  const seg1 = body.slice(0, 2);
  const seg2 = body.slice(2, 4);
  const seg3 = body.slice(4, 6);
  const seg4 = body.slice(6, 14);
  const display = `${seg1}-${seg2}-${seg3}-${seg4}`;
  return parsed.kind === "provisional" ? `${PROVISIONAL_PREFIX}${display}` : display;
}

/**
 * Extract the state code from a ULPIN. Convenience wrapper around `parseUlpin`.
 *
 * The returned string is uppercase and may be cast to `StateCode` once the
 * caller has confirmed the value is in the supported set. We deliberately
 * return `string` here to avoid implying the format is self-validating against
 * the Karnataka-only MVP scope.
 */
export function extractStateCode(input: string): string {
  return parseUlpin(input).stateCode;
}

/**
 * Narrow `extractStateCode` to a known `StateCode`. Useful at boundaries where
 * we want to reject anything outside the supported set immediately.
 */
export function extractSupportedStateCode(input: string, supported: ReadonlySet<StateCode>): StateCode {
  const code = extractStateCode(input);
  for (const s of supported) {
    if (s === code) return s;
  }
  throw new InvalidUlpinError(input, `state code "${code}" is not in the supported set`);
}
