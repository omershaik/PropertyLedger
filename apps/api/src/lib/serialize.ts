/**
 * Serialization helpers for the API ↔ domain boundary.
 *
 * RULES (the load-bearing ones):
 *
 *   1. **Field naming is camelCase everywhere on the wire.** The schemas in
 *      `./schemas.ts` enforce this. Never silently snake_case a field.
 *   2. **Dates** are `Date` in domain code, ISO-8601 UTC strings on the wire.
 *      Conversion happens explicitly via `toIsoUtc` / `fromIso`.
 *   3. **Bytes** (Uint8Array) are `0x`-prefixed lowercase hex on the wire.
 *      Conversion happens explicitly via `bytesToHex` / `hexToBytes`.
 *   4. **Never use** `JSON.stringify(value)` to send domain types over the
 *      wire — it'll mangle Dates (locale-formatted) and silently drop
 *      Uint8Array (becomes `{}`). Always run domain → wire shape through a
 *      Zod `.transform()` or one of the helpers below.
 */

const HEX_CHARS = "0123456789abcdef";
const HEX_RE = /^0x[0-9a-fA-F]*$/;

// ─────────────────────────────────────────────────────────────────────────────
// Bytes ↔ hex
// ─────────────────────────────────────────────────────────────────────────────

export function bytesToHex(bytes: Uint8Array): string {
  let out = "0x";
  for (const b of bytes) {
    out += HEX_CHARS[(b >>> 4) & 0xf];
    out += HEX_CHARS[b & 0xf];
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  if (!HEX_RE.test(hex)) {
    throw new Error(`expected 0x-prefixed hex string, got "${hex}"`);
  }
  const body = hex.slice(2);
  if (body.length % 2 !== 0) {
    throw new Error(`hex string must have even length, got length ${String(body.length)}`);
  }
  const out = new Uint8Array(body.length / 2);
  for (let i = 0; i < body.length; i += 2) {
    out[i / 2] = parseInt(body.slice(i, i + 2), 16);
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// Dates ↔ ISO-8601
// ─────────────────────────────────────────────────────────────────────────────

export function toIsoUtc(d: Date): string {
  if (Number.isNaN(d.getTime())) {
    throw new Error("cannot serialize an invalid Date");
  }
  return d.toISOString();
}

export function fromIso(s: string): Date {
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`invalid ISO date string: "${s}"`);
  }
  return d;
}
