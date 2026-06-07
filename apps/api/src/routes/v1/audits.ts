import {
  METHODOLOGY_V1_0,
  MissingCheckRunnerError,
  runAudit,
  type CertificateIssuer,
  type CheckRunnerRegistry,
  type Methodology,
} from "@propertyledger/core";
import { ManualDataSource } from "@propertyledger/data-sources";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  auditStateToSummary,
  signedCertificateToResponse,
} from "../../lib/api-mapping.js";
import {
  auditSummarySchema,
  createAuditRequestSchema,
  errorResponseSchema,
  signedCertificateResponseSchema,
  submitAuditDataRequestSchema,
} from "../../lib/schemas.js";
import { fromIso } from "../../lib/serialize.js";
import type { ApiStore, AuditState } from "../../lib/store.js";

/**
 * Audit lifecycle routes.
 *
 * Workflow (no persistence yet — everything in-memory):
 *
 *   1. POST   /v1/audits                 → create draft (returns auditId)
 *   2. PUT    /v1/audits/:auditId/data   → submit the manual data set
 *   3. POST   /v1/audits/:auditId/publish → run pipeline + sign + return cert
 *   4. GET    /v1/audits/:auditId        → fetch state at any point
 *
 * The handlers are thin: validate via Zod (the shared schemas in lib/schemas.ts),
 * dispatch into runAudit, map domain → wire via lib/api-mapping.ts.
 */

export interface AuditsRoutesOptions {
  store: ApiStore;
  issuer: CertificateIssuer;
  runners: CheckRunnerRegistry;
  /** Defaults to METHODOLOGY_V1_0; tests inject a fixed-version methodology. */
  methodology?: Methodology;
  /** Inject a deterministic clock for tests. Defaults to `new Date()`. */
  clock?: () => Date;
  /** Inject a deterministic id generator for tests. Defaults to randomUUID. */
  generateId?: () => string;
}

export function makeAuditsRoutes(opts: AuditsRoutesOptions): FastifyPluginAsyncZod {
  const methodology = opts.methodology ?? METHODOLOGY_V1_0;
  const clock = opts.clock ?? (() => new Date());
  const generateId = opts.generateId ?? (() => randomUUID());

  return async (app) => {
    // ── 1. Create audit ────────────────────────────────────────────────────
    app.post(
      "/audits",
      {
        schema: {
          body: createAuditRequestSchema,
          response: {
            201: auditSummarySchema,
            400: errorResponseSchema,
          },
          tags: ["audits"],
          summary: "Create a draft audit for a property.",
        },
      },
      async (req, reply) => {
        const auditId = generateId();
        const source = new ManualDataSource({
          stateCode: req.body.property.stateCode,
          clock,
        });
        source.registerProperty(req.body.property.ulpin, req.body.property.legacyIdentifiers);
        const state: AuditState = {
          auditId,
          status: "draft",
          property: req.body.property,
          projectName: req.body.projectName,
          developerName: req.body.developerName,
          methodologyVersion: req.body.methodologyVersion ?? methodology.version,
          source,
          createdAt: clock(),
        };
        opts.store.putAudit(state);
        await reply.code(201).send(auditStateToSummary(state));
      },
    );

    // ── 2. Submit manual data ──────────────────────────────────────────────
    app.put(
      "/audits/:auditId/data",
      {
        schema: {
          params: z.object({ auditId: z.string().uuid() }).strict(),
          body: submitAuditDataRequestSchema,
          response: {
            200: auditSummarySchema,
            404: errorResponseSchema,
            409: errorResponseSchema,
          },
          tags: ["audits"],
          summary: "Attach manual data to an audit. Replaces any prior submission.",
        },
      },
      async (req, reply) => {
        const audit = opts.store.getAudit(req.params.auditId);
        if (audit === undefined) {
          return reply.code(404).send(notFound("audit", req.params.auditId));
        }
        if (audit.status === "published") {
          return reply
            .code(409)
            .send(conflict("audit-already-published", "audit is published; data is frozen"));
        }

        // Reset the source to drop any prior submission.
        const source = new ManualDataSource({
          stateCode: audit.property.stateCode,
          clock,
        });
        source.registerProperty(audit.property.ulpin, audit.property.legacyIdentifiers);

        for (const e of req.body.encumbrances) {
          source.addEncumbrance(audit.property.ulpin, {
            registeredAt: fromIso(e.registeredAt),
            encumbranceType: e.encumbranceType,
            counterparty: e.counterparty,
            isReleased: e.isReleased,
            ...(e.amount !== undefined ? { amount: e.amount } : {}),
            ...(e.documentNumber !== undefined ? { documentNumber: e.documentNumber } : {}),
            ...(e.releasedAt !== undefined ? { releasedAt: fromIso(e.releasedAt) } : {}),
            ...(e.evidenceUri !== undefined ? { evidenceUri: e.evidenceUri } : {}),
          });
        }
        for (const t of req.body.titleChain) {
          source.addTitleChainEntry(audit.property.ulpin, {
            ownerHash: t.ownerHash,
            fromDate: fromIso(t.fromDate),
            acquisitionType: t.acquisitionType,
            ...(t.toDate !== undefined ? { toDate: fromIso(t.toDate) } : {}),
            ...(t.documentNumber !== undefined ? { documentNumber: t.documentNumber } : {}),
            ...(t.evidenceUri !== undefined ? { evidenceUri: t.evidenceUri } : {}),
          });
        }
        for (const r of req.body.rera) {
          source.addRera(audit.property.ulpin, {
            registrationNumber: r.registrationNumber,
            status: r.status,
            promoterName: r.promoterName,
            ...(r.validUntil !== undefined ? { validUntil: fromIso(r.validUntil) } : {}),
            ...(r.evidenceUri !== undefined ? { evidenceUri: r.evidenceUri } : {}),
          });
        }
        for (const l of req.body.litigation) {
          source.addLitigation(audit.property.ulpin, {
            forum: l.forum,
            caseNumber: l.caseNumber,
            filedAt: fromIso(l.filedAt),
            nature: l.nature,
            status: l.status,
            impact: l.impact,
            ...(l.evidenceUri !== undefined ? { evidenceUri: l.evidenceUri } : {}),
          });
        }
        for (const a of req.body.approvals) {
          source.addApproval(audit.property.ulpin, {
            approvalType: a.approvalType,
            issuingAuthority: a.issuingAuthority,
            referenceNumber: a.referenceNumber,
            issuedAt: fromIso(a.issuedAt),
            isRevoked: a.isRevoked,
            ...(a.evidenceUri !== undefined ? { evidenceUri: a.evidenceUri } : {}),
          });
        }
        for (const p of req.body.promoter) {
          source.addPromoter(audit.property.ulpin, {
            entityIdentifier: p.entityIdentifier,
            entityName: p.entityName,
            flags: p.flags,
            ...(p.evidenceUri !== undefined ? { evidenceUri: p.evidenceUri } : {}),
          });
        }

        const updated: AuditState = {
          ...audit,
          source,
          status: "data-submitted",
        };
        opts.store.putAudit(updated);
        await reply.code(200).send(auditStateToSummary(updated));
      },
    );

    // ── 3. Publish (run pipeline + sign) ───────────────────────────────────
    app.post(
      "/audits/:auditId/publish",
      {
        schema: {
          params: z.object({ auditId: z.string().uuid() }).strict(),
          response: {
            200: signedCertificateResponseSchema,
            404: errorResponseSchema,
            409: errorResponseSchema,
            500: errorResponseSchema,
          },
          tags: ["audits"],
          summary:
            "Run the audit pipeline against submitted data and issue a signed certificate.",
        },
      },
      async (req, reply) => {
        const audit = opts.store.getAudit(req.params.auditId);
        if (audit === undefined) {
          return reply.code(404).send(notFound("audit", req.params.auditId));
        }
        if (audit.status === "draft") {
          return reply
            .code(409)
            .send(conflict("no-data-submitted", "submit audit data via PUT /data before publishing"));
        }
        if (audit.status === "published") {
          // Idempotent: return the existing certificate.
          if (audit.signedCertificate === undefined) {
            return reply.code(500).send({
              error: { code: "internal-state", message: "published audit missing signed certificate" },
            });
          }
          return reply.code(200).send(signedCertificateToResponse(audit.signedCertificate));
        }

        const issuedAt = clock();
        const certificateId = makeCertificateId(audit.property.stateCode, issuedAt);

        try {
          const out = await runAudit({
            property: audit.property,
            methodology,
            dataSources: [audit.source],
            runners: opts.runners,
            issuer: opts.issuer,
            certificate: {
              certificateId,
              projectName: audit.projectName,
              developerName: audit.developerName,
              issuedAt,
            },
            signedAt: issuedAt,
            scoringOptions: { allowExampleChecks: true },
          });

          const updated: AuditState = {
            ...audit,
            status: "published",
            publishedAt: issuedAt,
            certificateId,
            signedCertificate: out.signed,
            trustScore: out.score.score,
            grade: out.score.grade,
          };
          opts.store.putAudit(updated);
          await reply.code(200).send(signedCertificateToResponse(out.signed));
        } catch (err) {
          if (err instanceof MissingCheckRunnerError) {
            return reply.code(500).send({
              error: {
                code: "missing-check-runner",
                message: err.message,
                details: { checkIds: err.checkIds },
              },
            });
          }
          throw err;
        }
      },
    );

    // ── 4. Fetch audit state ───────────────────────────────────────────────
    app.get(
      "/audits/:auditId",
      {
        schema: {
          params: z.object({ auditId: z.string().uuid() }).strict(),
          response: {
            200: auditSummarySchema,
            404: errorResponseSchema,
          },
          tags: ["audits"],
          summary: "Fetch the current state of an audit.",
        },
      },
      async (req, reply) => {
        const audit = opts.store.getAudit(req.params.auditId);
        if (audit === undefined) {
          return reply.code(404).send(notFound("audit", req.params.auditId));
        }
        await reply.code(200).send(auditStateToSummary(audit));
      },
    );
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Internals
// ─────────────────────────────────────────────────────────────────────────────

let certificateCounter = 0;

/**
 * Generate a stable certificate id of the form `PLG-<state>-<year>-<6-digit-seq>`.
 *
 * In-memory counter for the MVP; production replaces this with a DB sequence
 * (no risk of collisions across processes).
 */
function makeCertificateId(stateCode: string, issuedAt: Date): string {
  certificateCounter += 1;
  const year = issuedAt.getUTCFullYear();
  const seq = String(certificateCounter).padStart(6, "0");
  return `PLG-${stateCode}-${String(year)}-${seq}`;
}

function notFound(kind: string, id: string) {
  return {
    error: { code: "not-found", message: `${kind} "${id}" not found` },
  };
}

function conflict(code: string, message: string) {
  return { error: { code, message } };
}
