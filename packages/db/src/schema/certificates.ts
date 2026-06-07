import { relations } from "drizzle-orm";
import {
  bigint,
  customType,
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { audits } from "./audits.js";
import { certificateStatusEnum } from "./enums.js";

const bytea = customType<{ data: Uint8Array; notNull: false; default: false }>({
  dataType() {
    return "bytea";
  },
});

/**
 * `certificates` — one row per published audit.
 *
 * Architectural rule (CLAUDE.md, Principle 4):
 *   - Every certificate is canonically encoded, SHA-256 hashed, ECDSA-signed
 *     by PropertyLedger's issuer key, anchored to Polygon, and written to the
 *     PropertyGraph contract on the Avalanche subnet.
 *   - A published certificate is NEVER modified. Updates create a new
 *     certificate that supersedes the old one. The old hash remains on-chain
 *     forever. Status flips to `superseded` on the prior row.
 */
export const certificates = pgTable(
  "certificates",
  {
    id: uuid().primaryKey().defaultRandom(),
    auditId: uuid("audit_id")
      .notNull()
      .references(() => audits.id, { onDelete: "restrict" }),
    /** SHA-256 of the canonical certificate JSON. Globally unique. */
    contentHash: bytea("content_hash").notNull(),
    /** ECDSA signature from PropertyLedger's issuer key over `content_hash`. */
    signature: bytea("signature").notNull(),
    /** Polygon mainnet anchor transaction. Null until the on-chain write confirms. */
    polygonTxHash: bytea("polygon_tx_hash"),
    polygonBlockNumber: bigint("polygon_block_number", { mode: "bigint" }),
    /** PropertyGraph (Avalanche subnet) write transaction. Null until confirmed. */
    subnetTxHash: bytea("subnet_tx_hash"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    status: certificateStatusEnum().notNull().default("active"),
  },
  (t) => [
    uniqueIndex("certificates_content_hash_uniq").on(t.contentHash),
    index("certificates_audit_idx").on(t.auditId),
    index("certificates_status_idx").on(t.status),
  ],
);

export const certificatesRelations = relations(certificates, ({ one }) => ({
  audit: one(audits, {
    fields: [certificates.auditId],
    references: [audits.id],
  }),
}));
