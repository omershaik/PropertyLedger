/**
 * Core property domain types.
 *
 * These types are the canonical shape of a property record across PropertyLedger.
 * They are deliberately decoupled from any data source, persistence layer, or
 * blockchain — those concerns live downstream.
 *
 * Architectural rules these types encode (see CLAUDE.md):
 *
 *   1. ULPIN is the canonical primary key. State-specific identifiers (Khata,
 *      Patta, Survey Number, IGR Doc ID) are aliases stored in `legacyIdentifiers`.
 *   2. Properties without a registered ULPIN get a provisional one prefixed with
 *      `PL-` in the same 14-character format (e.g., `PL-KA-29-01-23456`).
 *   3. The state code is fixed to a known set; expanding states is a deliberate
 *      decision, not an accidental string typo.
 */

/**
 * Two-letter ISO-style code for an Indian state where PropertyLedger operates.
 *
 * MVP scope (CLAUDE.md): Karnataka only. Expansion to other states requires
 * conscious additions here AND a new `DataSource` implementation that supports
 * the relevant capabilities for that state.
 */
export type StateCode = "KA";

/**
 * A canonical or provisional ULPIN.
 *
 * Format:
 *   - Canonical (registered with the state): 14-character alphanumeric, e.g.
 *     `KA29010234567890` (or with hyphens for display: `KA-29-01-0234567890`).
 *   - Provisional (PropertyLedger-issued, used until the state issues one):
 *     `PL-` prefix + 14-character body, e.g. `PL-KA-29-01-23456`.
 *
 * The shape is enforced at the boundary (resolver / validator) rather than via
 * a structural type, so that consumers never need to branch on the format.
 */
export type Ulpin = string;

/**
 * State-specific property identifiers. Every key is optional because each state
 * exposes a different combination, and a property may have only one or two of
 * these on first ingest.
 */
export interface LegacyIdentifiers {
  /** BBMP / municipal khata number (Karnataka). */
  khata?: string;
  /** Survey number — the most common state-level identifier. */
  surveyNumber?: string;
  /** PID (Property Identification number) — Bengaluru-specific. */
  pid?: string;
  /** IGR (Inspector General of Registration) document number. */
  igrDocNumber?: string;
  /** Patta number (relevant in some southern states). */
  patta?: string;
}

/**
 * What you pass to a `DataSource` when fetching property data. A property can
 * be looked up by its canonical ULPIN, or — when no ULPIN exists yet — by any
 * recognised legacy identifier scoped to a state.
 *
 * The `DataSource` is responsible for resolving the identifier to a concrete
 * record on its end and returning data in canonical shapes.
 */
export type PropertyIdentifier =
  | { kind: "ulpin"; ulpin: Ulpin }
  | { kind: "legacy"; stateCode: StateCode; legacy: LegacyIdentifiers };

/**
 * The canonical property record. Every projection of a property — derived from
 * the event store, hydrated from a `DataSource`, or rendered into a certificate
 * — conforms to this shape.
 */
export interface PropertyRecord {
  /** Canonical 14-char ULPIN, or PL-prefixed provisional ULPIN. Never null. */
  ulpin: Ulpin;
  /** True when the ULPIN is PropertyLedger-issued (PL-prefixed) rather than state-issued. */
  isProvisional: boolean;
  /** State this property sits in. */
  stateCode: StateCode;
  /** All known state-specific identifiers. Many-to-one with the canonical record. */
  legacyIdentifiers: LegacyIdentifiers;
}
