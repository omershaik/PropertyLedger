import { relations } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import {
  auditCheckResultEnum,
  auditGradeEnum,
  auditStatusEnum,
} from "./enums.js";
import { projects } from "./projects.js";

/**
 * `audits` — one row per audit run.
 *
 * Architectural rule (CLAUDE.md, Principles 4 & 5):
 *   - Once `status = published`, the row is immutable. Corrections create a
 *     successor audit and mark the old one `superseded`.
 *   - Every audit records its `methodology_version` so we never need to guess
 *     which scoring rules applied.
 *   - The score (`trust_score`) is 0–1000. The grade is derived from the band
 *     and stored denormalised for query speed; A ≥ 850, B 700–849, C 500–699,
 *     D < 500 (per CLAUDE.md).
 */
export const audits = pgTable(
  "audits",
  {
    id: uuid().primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "restrict" }),
    /** e.g. "v1.0", "v1.1". Immutable per audit. */
    methodologyVersion: text("methodology_version").notNull(),
    status: auditStatusEnum().notNull().default("pending"),
    /** 0–1000. Null until the audit reaches `review` or later. */
    trustScore: smallint("trust_score"),
    grade: auditGradeEnum(),
    panelLawyerId: uuid("panel_lawyer_id"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** When this audit was superseded by a newer one, if applicable. */
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
  },
  (t) => [
    index("audits_project_idx").on(t.projectId),
    index("audits_status_idx").on(t.status),
  ],
);

/**
 * `audit_check_results` — one row per check (e.g. T-001, R-003) per audit.
 *
 * The `weight_contribution` column stores the points this check actually
 * contributed to the audit's final score. It exists alongside the result so
 * we never have to recompute scoring history when the algorithm version
 * changes — every published audit's breakdown is frozen here.
 */
export const auditCheckResults = pgTable(
  "audit_check_results",
  {
    auditId: uuid("audit_id")
      .notNull()
      .references(() => audits.id, { onDelete: "cascade" }),
    /** Stable check identifier from the audit framework, e.g. "T-001". */
    checkId: text("check_id").notNull(),
    result: auditCheckResultEnum().notNull(),
    weightContribution: integer("weight_contribution").notNull(),
    /** S3 / Supabase Storage URLs to evidence documents. */
    evidenceUris: text("evidence_uris").array(),
    notes: text(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.auditId, t.checkId] }),
    index("audit_check_results_check_idx").on(t.checkId),
  ],
);

export const auditsRelations = relations(audits, ({ one, many }) => ({
  project: one(projects, {
    fields: [audits.projectId],
    references: [projects.id],
  }),
  checkResults: many(auditCheckResults),
}));

export const auditCheckResultsRelations = relations(auditCheckResults, ({ one }) => ({
  audit: one(audits, {
    fields: [auditCheckResults.auditId],
    references: [audits.id],
  }),
}));
