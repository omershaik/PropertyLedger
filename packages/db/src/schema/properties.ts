import { relations } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { dataSourceEnum, identifierTypeEnum, stateCodeEnum } from "./enums.js";

/**
 * Postgres `bytea` typed as `Uint8Array` end-to-end. Used for hashes and
 * signatures so we never round-trip them through hex strings unintentionally.
 */
const bytea = customType<{ data: Uint8Array; notNull: false; default: false }>({
  dataType() {
    return "bytea";
  },
});

/**
 * `properties` — one row per ULPIN.
 *
 * Architectural rule (CLAUDE.md):
 *   - ULPIN is the primary key. Never key by survey number, khata, or any
 *     state-specific identifier at the storage layer.
 *   - Provisional ULPINs (PL-prefixed) live in this same table; the
 *     `is_provisional` flag distinguishes them.
 */
export const properties = pgTable(
  "properties",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** 14-char canonical ULPIN, or PL- prefixed provisional. Unique within the table. */
    ulpin: varchar({ length: 32 }).notNull(),
    isProvisional: boolean("is_provisional").notNull().default(false),
    stateCode: stateCodeEnum("state_code").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("properties_ulpin_uniq").on(t.ulpin)],
);

/**
 * `property_legacy_identifiers` — many-to-one with `properties`.
 *
 * Each row is one (state-specific identifier kind, value) pair, scoped to the
 * source that asserted it. A property can have multiple khata records over
 * time, multiple survey numbers post-subdivision, etc. We never collapse them.
 */
export const propertyLegacyIdentifiers = pgTable(
  "property_legacy_identifiers",
  {
    id: uuid().primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    identifierType: identifierTypeEnum("identifier_type").notNull(),
    identifierValue: text("identifier_value").notNull(),
    source: dataSourceEnum().notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("property_legacy_identifiers_property_idx").on(t.propertyId),
    index("property_legacy_identifiers_lookup_idx").on(t.identifierType, t.identifierValue),
  ],
);

/**
 * `property_events` — the event store. APPEND-ONLY.
 *
 * Architectural rule (CLAUDE.md, Principle 3): never UPDATE a property record
 * in place. Always append an event. Computed views (current owner, current
 * encumbrances) are projections — derive them, don't store them as ground truth.
 *
 * The event payload lives in `data` (JSONB) typed against `PropertyEvent` in
 * `@propertyledger/core`. The repository layer should encode/decode against
 * that union and never read raw JSONB into application code.
 */
export const propertyEvents = pgTable(
  "property_events",
  {
    id: uuid().primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "restrict" }),
    /** Event discriminant — matches `PropertyEvent["type"]` in @propertyledger/core. */
    eventType: text("event_type").notNull(),
    /** When this happened in the real world. */
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    /** When PropertyLedger learned about it. */
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    /** Stable identifier of the DataSource that produced this event. */
    sourceId: text("source_id").notNull(),
    /** Event-type-specific payload. Must validate against the corresponding PropertyEvent variant. */
    data: jsonb().notNull(),
    /** S3 / Supabase Storage URL to the source document, if any. */
    evidenceUri: text("evidence_uri"),
    /** SHA-256 hash of (eventType, observedAt, data) — for de-duplication and integrity. */
    hash: bytea("hash"),
  },
  (t) => [
    index("property_events_property_idx").on(t.propertyId),
    index("property_events_observed_at_idx").on(t.observedAt),
    index("property_events_type_idx").on(t.eventType),
  ],
);

// Relations ──────────────────────────────────────────────────────────────────

export const propertiesRelations = relations(properties, ({ many }) => ({
  legacyIdentifiers: many(propertyLegacyIdentifiers),
  events: many(propertyEvents),
}));

export const propertyLegacyIdentifiersRelations = relations(
  propertyLegacyIdentifiers,
  ({ one }) => ({
    property: one(properties, {
      fields: [propertyLegacyIdentifiers.propertyId],
      references: [properties.id],
    }),
  }),
);

export const propertyEventsRelations = relations(propertyEvents, ({ one }) => ({
  property: one(properties, {
    fields: [propertyEvents.propertyId],
    references: [properties.id],
  }),
}));
