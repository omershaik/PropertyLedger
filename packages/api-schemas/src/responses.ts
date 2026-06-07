import { z } from "zod";

/**
 * Wire shapes for API responses — the single source of truth shared between
 * `apps/api` (which produces them) and `apps/web` (which consumes them).
 *
 * Naming contract is enforced where these are USED — see
 * `apps/api/src/lib/schemas.test.ts` for the strict-mode + camelCase tests
 * that fail the build if anyone introduces snake_case anywhere downstream.
 *
 * Discipline:
 *   - Every field is camelCase.
 *   - Every object is `.strict()`.
 *   - Bytes on the wire are `0x`-prefixed lowercase hex.
 *   - Dates on the wire are ISO-8601 UTC strings.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Primitives
// ─────────────────────────────────────────────────────────────────────────────

export const hexBytesSchema = z
  .string()
  .regex(/^0x([0-9a-f]{2})*$/, { message: "expected 0x-prefixed lowercase hex" });

export const isoDateTimeSchema = z.string().datetime({ offset: false });

export const ulpinSchema = z.string().min(1);

export const stateCodeSchema = z.enum(["KA"]);

export const gradeSchema = z.enum(["A", "B", "C", "D"]);

// ─────────────────────────────────────────────────────────────────────────────
// Property
// ─────────────────────────────────────────────────────────────────────────────

export const legacyIdentifiersSchema = z
  .object({
    khata: z.string().optional(),
    surveyNumber: z.string().optional(),
    pid: z.string().optional(),
    igrDocNumber: z.string().optional(),
    patta: z.string().optional(),
  })
  .strict();

export const propertySchema = z
  .object({
    ulpin: ulpinSchema,
    isProvisional: z.boolean(),
    stateCode: stateCodeSchema,
    legacyIdentifiers: legacyIdentifiersSchema,
  })
  .strict();

// ─────────────────────────────────────────────────────────────────────────────
// Audit summary (response only — request shapes stay in apps/api)
// ─────────────────────────────────────────────────────────────────────────────

export const auditStatusSchema = z.enum(["draft", "data-submitted", "published"]);

export const auditSummarySchema = z
  .object({
    auditId: z.string().uuid(),
    status: auditStatusSchema,
    property: propertySchema,
    projectName: z.string(),
    developerName: z.string(),
    methodologyVersion: z.string(),
    createdAt: isoDateTimeSchema,
    publishedAt: isoDateTimeSchema.optional(),
    certificateId: z.string().optional(),
    trustScore: z.number().int().min(0).max(1000).optional(),
    grade: gradeSchema.optional(),
  })
  .strict();

// ─────────────────────────────────────────────────────────────────────────────
// Certificate (the public-verification payload)
// ─────────────────────────────────────────────────────────────────────────────

export const certificateContentSchema = z
  .object({
    certificateId: z.string(),
    ulpin: ulpinSchema,
    projectName: z.string(),
    developerName: z.string(),
    trustScore: z.number().int().min(0).max(1000),
    grade: gradeSchema,
    methodologyVersion: z.string(),
    issuedAt: isoDateTimeSchema,
    validUntil: isoDateTimeSchema,
  })
  .strict();

export const certificateEnvelopeSchema = z
  .object({
    contentHash: hexBytesSchema,
    signature: hexBytesSchema,
    issuerPublicKey: hexBytesSchema,
    issuerKeyId: z.string(),
    signedAt: isoDateTimeSchema,
  })
  .strict();

export const signedCertificateResponseSchema = z
  .object({
    content: certificateContentSchema,
    envelope: certificateEnvelopeSchema,
  })
  .strict();

// ─────────────────────────────────────────────────────────────────────────────
// Errors
// ─────────────────────────────────────────────────────────────────────────────

export const errorResponseSchema = z
  .object({
    error: z
      .object({
        code: z.string(),
        message: z.string(),
        details: z.unknown().optional(),
      })
      .strict(),
  })
  .strict();

// ─────────────────────────────────────────────────────────────────────────────
// Inferred types — convenient for consumer code
// ─────────────────────────────────────────────────────────────────────────────

export type AuditSummary = z.infer<typeof auditSummarySchema>;
export type AuditStatus = z.infer<typeof auditStatusSchema>;
export type Property = z.infer<typeof propertySchema>;
export type LegacyIdentifiers = z.infer<typeof legacyIdentifiersSchema>;
export type CertificateContent = z.infer<typeof certificateContentSchema>;
export type CertificateEnvelope = z.infer<typeof certificateEnvelopeSchema>;
export type SignedCertificateResponse = z.infer<typeof signedCertificateResponseSchema>;
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
export type Grade = z.infer<typeof gradeSchema>;
export type StateCode = z.infer<typeof stateCodeSchema>;
