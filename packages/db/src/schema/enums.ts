import { pgEnum } from "drizzle-orm/pg-core";

/**
 * Postgres enums shared across schema modules.
 *
 * Discipline: enums are additive only. Adding a value is a non-breaking migration;
 * removing one is destructive and requires a planned data migration first.
 */

/** Two-letter Indian state code. MVP: Karnataka only. */
export const stateCodeEnum = pgEnum("state_code", ["KA"]);

/** Identifier kinds we recognise as state-specific aliases of a property. */
export const identifierTypeEnum = pgEnum("identifier_type", [
  "khata",
  "survey_number",
  "pid",
  "igr_doc",
  "patta",
]);

/** Stable machine identifiers for every `DataSource` we ingest from. */
export const dataSourceEnum = pgEnum("data_source", [
  "kaveri",
  "bhoomi",
  "rera-ka",
  "ecourts",
  "landeed",
  "manual",
  "mca",
  "ibbi",
]);

/** Audit lifecycle. Once `published`, the row is immutable; corrections create a successor. */
export const auditStatusEnum = pgEnum("audit_status", [
  "pending",
  "in_progress",
  "review",
  "published",
  "superseded",
]);

/** Trust Score grade — derived from the score band, denormalised here for query speed. */
export const auditGradeEnum = pgEnum("audit_grade", ["A", "B", "C", "D"]);

/** Result of a single audit check inside the 47-point framework. */
export const auditCheckResultEnum = pgEnum("audit_check_result", [
  "pass",
  "fail",
  "partial",
  "na",
]);

/** Certificate lifecycle. `superseded` means a newer version exists with the same project. */
export const certificateStatusEnum = pgEnum("certificate_status", [
  "active",
  "revoked",
  "superseded",
]);
