import { InvalidCertificateError } from "./types.js";

/**
 * Canonical JSON encoding for PropertyLedger certificates.
 *
 * "Canonical" = the same logical value always serializes to the same byte
 * sequence, on any machine, in any version of the runtime, forever. This is
 * the input to the SHA-256 hash that gets signed and anchored on-chain — a
 * single byte of nondeterminism would invalidate every certificate ever
 * issued under this version.
 *
 * Rules (and why each one matters):
 *
 *   1. **Object keys sorted lexicographically (UTF-16 code units).**
 *      `JSON.stringify` follows insertion order, which depends on how the
 *      object was built. Sorting removes that dependency.
 *
 *   2. **No whitespace.** No newlines, no spaces between keys/values.
 *      `JSON.stringify(x)` (no second arg) already does this; we depend on it.
 *
 *   3. **`undefined` fields are dropped, not encoded as `null`.** A field that
 *      isn't set has no representation. This avoids accidental schema drift
 *      where adding an optional field would change the hash for every prior
 *      certificate.
 *
 *   4. **`null` values ARE encoded.** `null` is a deliberate value (the
 *      caller chose it), distinct from "absent". `null` and `undefined` mean
 *      different things here.
 *
 *   5. **`Date` → ISO-8601 UTC with milliseconds (`Z` suffix).** Local time
 *      zones, locale-formatted strings, or millisecond-truncated forms
 *      (`toISOString` always uses milliseconds) would all break determinism.
 *
 *   6. **`Uint8Array` → lowercase hex.** Binary data needs a textual form
 *      and `0x...` hex is the convention every chain tool understands.
 *
 *   7. **`bigint` → decimal string.** `JSON.stringify` throws on bigint.
 *      Decimal strings round-trip cleanly.
 *
 *   8. **Reject NaN, Infinity, -Infinity.** Not representable in JSON; would
 *      otherwise stringify as `null` and silently corrupt the hash.
 *
 *   9. **Reject functions, symbols, undefined-at-the-top-level.** Defensive
 *      against accidentally serializing a half-built object.
 *
 *  10. **Arrays preserve order.** Order is meaningful. Sorting array items
 *      would corrupt list semantics.
 *
 * Cycle detection: a self-referential object would otherwise infinite-loop.
 * We detect cycles via a `WeakSet` and throw `InvalidCertificateError`.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/** Canonicalize a value into the deterministic byte string used for hashing. */
export function canonicalize(value: unknown): string {
  return canonicalizeValue(value, new WeakSet<object>());
}

/** Convenience: canonicalize then encode UTF-8 bytes (what gets hashed). */
export function canonicalizeToBytes(value: unknown): Uint8Array {
  return new TextEncoder().encode(canonicalize(value));
}

// ─────────────────────────────────────────────────────────────────────────────
// Internals
// ─────────────────────────────────────────────────────────────────────────────

function canonicalizeValue(value: unknown, seen: WeakSet<object>): string {
  // Primitives — null first because `typeof null === "object"`.
  if (value === null) return "null";
  if (value === undefined) {
    throw new InvalidCertificateError("undefined is not a representable JSON value");
  }

  const t = typeof value;

  if (t === "boolean") return value ? "true" : "false";

  if (t === "number") {
    if (!Number.isFinite(value as number)) {
      throw new InvalidCertificateError(
        `non-finite number (${String(value)}) cannot be canonicalized`,
      );
    }
    return JSON.stringify(value);
  }

  if (t === "bigint") {
    return JSON.stringify((value as bigint).toString(10));
  }

  if (t === "string") return JSON.stringify(value);

  if (t === "function" || t === "symbol") {
    throw new InvalidCertificateError(`${t} cannot be canonicalized`);
  }

  // From here on, value is an object.
  const obj = value as object;

  if (seen.has(obj)) {
    throw new InvalidCertificateError("cycle detected during canonicalization");
  }
  seen.add(obj);

  try {
    if (obj instanceof Date) {
      const ts = obj.getTime();
      if (Number.isNaN(ts)) {
        throw new InvalidCertificateError("invalid Date (NaN timestamp)");
      }
      return JSON.stringify(obj.toISOString());
    }

    if (obj instanceof Uint8Array) {
      return JSON.stringify(toHex(obj));
    }

    if (Array.isArray(obj)) {
      const parts = obj.map((item) => canonicalizeValue(item, seen));
      return `[${parts.join(",")}]`;
    }

    // Plain object: sort keys, drop entries whose value is `undefined`.
    if (isPlainObject(obj)) {
      const keys = Object.keys(obj).sort();
      const entries: string[] = [];
      for (const k of keys) {
        const v = (obj as Record<string, unknown>)[k];
        if (v === undefined) continue;
        entries.push(`${JSON.stringify(k)}:${canonicalizeValue(v, seen)}`);
      }
      return `{${entries.join(",")}}`;
    }

    throw new InvalidCertificateError(
      `unsupported value type: ${Object.prototype.toString.call(obj)}`,
    );
  } finally {
    seen.delete(obj);
  }
}

function isPlainObject(o: object): o is Record<string, unknown> {
  const proto = Object.getPrototypeOf(o) as unknown;
  return proto === Object.prototype || proto === null;
}

const HEX_CHARS = "0123456789abcdef";

/** Lower-case hex without `0x` prefix. The `0x` is added at the API boundary if needed. */
function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) {
    out += HEX_CHARS[(b >>> 4) & 0xf];
    out += HEX_CHARS[b & 0xf];
  }
  return out;
}
