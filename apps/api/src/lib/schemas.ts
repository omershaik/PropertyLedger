import {
  errorResponseSchema as sharedErrorResponseSchema,
  isoDateTimeSchema,
  propertySchema,
} from "@propertyledger/api-schemas";
import { z } from "zod";

/**
 * HTTP request schemas — apps/api owned.
 *
 * Response schemas live in `@propertyledger/api-schemas` and are re-exported
 * below so route handlers don't need two imports. Request schemas stay here
 * because they're API-internal (apps/web doesn't construct requests against
 * its own API).
 *
 * NAMING CONTRACT (the load-bearing one):
 *   - Every field name is camelCase. The unit test in `schemas.test.ts`
 *     fails the build if any schema introduces snake_case.
 *   - Every object schema is `.strict()` — unknown fields are rejected.
 */

// Re-export everything from the shared response package so route handlers
// have a single import surface.
export * from "@propertyledger/api-schemas";

// ─────────────────────────────────────────────────────────────────────────────
// Manual data submission shapes (request-only)
// ─────────────────────────────────────────────────────────────────────────────

const inrAmountSchema = z
  .object({
    value: z.string().regex(/^\d+$/, { message: "amount must be a non-negative integer string" }),
    currency: z.literal("INR"),
  })
  .strict();

export const encumbranceInputSchema = z
  .object({
    registeredAt: isoDateTimeSchema,
    encumbranceType: z.enum(["mortgage", "lien", "charge", "lease", "other"]),
    counterparty: z.string().min(1),
    amount: inrAmountSchema.optional(),
    documentNumber: z.string().optional(),
    isReleased: z.boolean(),
    releasedAt: isoDateTimeSchema.optional(),
    evidenceUri: z.string().url().optional(),
  })
  .strict();

export const titleChainEntryInputSchema = z
  .object({
    ownerHash: z.string().min(1),
    fromDate: isoDateTimeSchema,
    toDate: isoDateTimeSchema.optional(),
    acquisitionType: z.enum([
      "sale",
      "gift",
      "will",
      "partition",
      "court-order",
      "inheritance",
    ]),
    documentNumber: z.string().optional(),
    evidenceUri: z.string().url().optional(),
  })
  .strict();

export const reraInputSchema = z
  .object({
    registrationNumber: z.string().min(1),
    status: z.enum(["active", "expired", "cancelled", "suspended", "completed"]),
    validUntil: isoDateTimeSchema.optional(),
    promoterName: z.string().min(1),
    evidenceUri: z.string().url().optional(),
  })
  .strict();

export const litigationInputSchema = z
  .object({
    forum: z.enum([
      "district-court",
      "high-court",
      "supreme-court",
      "nclt",
      "consumer-forum",
    ]),
    caseNumber: z.string().min(1),
    filedAt: isoDateTimeSchema,
    nature: z.string().min(1),
    status: z.enum(["pending", "disposed"]),
    impact: z.enum(["low", "medium", "high"]),
    evidenceUri: z.string().url().optional(),
  })
  .strict();

export const approvalInputSchema = z
  .object({
    approvalType: z.enum([
      "occupancy-certificate",
      "completion-certificate",
      "building-plan-sanction",
      "fire-noc",
      "environmental-clearance",
      "land-use-conversion",
      "other",
    ]),
    issuingAuthority: z.string().min(1),
    referenceNumber: z.string().min(1),
    issuedAt: isoDateTimeSchema,
    isRevoked: z.boolean(),
    evidenceUri: z.string().url().optional(),
  })
  .strict();

export const promoterInputSchema = z
  .object({
    entityIdentifier: z.string().min(1),
    entityName: z.string().min(1),
    flags: z
      .array(
        z
          .object({
            kind: z.enum([
              "ibbi-defaulter",
              "rera-blacklist",
              "nclt-history",
              "mca-disqualified",
              "other",
            ]),
            detail: z.string(),
            sourceUri: z.string().url().optional(),
          })
          .strict(),
      )
      .default([]),
    evidenceUri: z.string().url().optional(),
  })
  .strict();

// ─────────────────────────────────────────────────────────────────────────────
// Audit lifecycle requests (api-only)
// ─────────────────────────────────────────────────────────────────────────────

export const createAuditRequestSchema = z
  .object({
    property: propertySchema,
    projectName: z.string().min(1),
    developerName: z.string().min(1),
    methodologyVersion: z.string().optional(),
  })
  .strict();

export const submitAuditDataRequestSchema = z
  .object({
    encumbrances: z.array(encumbranceInputSchema).default([]),
    titleChain: z.array(titleChainEntryInputSchema).default([]),
    rera: z.array(reraInputSchema).default([]),
    litigation: z.array(litigationInputSchema).default([]),
    approvals: z.array(approvalInputSchema).default([]),
    promoter: z.array(promoterInputSchema).default([]),
  })
  .strict();

// ─────────────────────────────────────────────────────────────────────────────
// Local re-export so route handlers that historically used `errorResponseSchema`
// from this file keep working. The shared definition is the same.
// ─────────────────────────────────────────────────────────────────────────────

export const errorResponseSchema = sharedErrorResponseSchema;

// ─────────────────────────────────────────────────────────────────────────────
// Inferred TS types for request bodies
// ─────────────────────────────────────────────────────────────────────────────

export type CreateAuditRequest = z.infer<typeof createAuditRequestSchema>;
export type SubmitAuditDataRequest = z.infer<typeof submitAuditDataRequestSchema>;
