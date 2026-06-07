import { InMemoryIssuer, METHODOLOGY_V1_0 } from "@propertyledger/core";
import type { FastifyInstance } from "fastify";
import { beforeEach, describe, expect, it } from "vitest";
import { createDevRunners } from "../../lib/runners.js";
import { InMemoryApiStore } from "../../lib/store.js";
import { buildServer } from "../../server.js";
import type { AppEnv } from "../../lib/env.js";

/**
 * End-to-end API tests via Fastify's `.inject()`. No actual HTTP socket;
 * routes run in-process for speed and determinism.
 */

const TEST_ENV: AppEnv = {
  NODE_ENV: "test",
  HOST: "127.0.0.1",
  PORT: 0,
  LOG_LEVEL: "silent",
};

const TEST_PRIV = new Uint8Array(32).fill(0x42);
const FIXED_NOW = new Date(Date.UTC(2026, 5, 4, 14, 23, 0, 0));
const FIXED_AUDIT_ID = "11111111-2222-4333-8444-555555555555";

const ULPIN = "KA29010234567X";

function buildTestServer(): Promise<FastifyInstance> {
  return buildServer(TEST_ENV, {
    store: new InMemoryApiStore(),
    issuer: new InMemoryIssuer({ keyId: "test-issuer", privateKey: TEST_PRIV }),
    runners: createDevRunners(),
    methodology: METHODOLOGY_V1_0,
    clock: () => FIXED_NOW,
    generateId: () => FIXED_AUDIT_ID,
  });
}

const VALID_PROPERTY = {
  ulpin: ULPIN,
  isProvisional: false,
  stateCode: "KA" as const,
  legacyIdentifiers: { khata: "BBMP-12345" },
};

const VALID_DATA_PAYLOAD = {
  encumbrances: [
    {
      registeredAt: "2024-10-01T00:00:00.000Z",
      encumbranceType: "mortgage" as const,
      counterparty: "HDFC Bank",
      isReleased: true,
      releasedAt: "2025-12-15T00:00:00.000Z",
    },
  ],
  titleChain: [
    {
      ownerHash: "h:owner-1",
      fromDate: "2018-03-12T00:00:00.000Z",
      toDate: "2024-09-04T00:00:00.000Z",
      acquisitionType: "sale" as const,
    },
    {
      ownerHash: "h:owner-2",
      fromDate: "2024-09-04T00:00:00.000Z",
      acquisitionType: "sale" as const,
    },
  ],
  rera: [
    {
      registrationNumber: "PRM/KA/RERA/1268/2025",
      status: "active" as const,
      promoterName: "VIRSA Developments",
    },
  ],
  litigation: [],
  approvals: [
    {
      approvalType: "land-use-conversion" as const,
      issuingAuthority: "Karnataka Revenue Dept",
      referenceNumber: "LUC-KA-2024-9988",
      issuedAt: "2024-02-10T00:00:00.000Z",
      isRevoked: false,
    },
  ],
  promoter: [
    {
      entityIdentifier: "DIN-12345678",
      entityName: "VIRSA Developments",
      flags: [],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// Lifecycle: create → submit data → publish → fetch
// ─────────────────────────────────────────────────────────────────────────────

describe("audit lifecycle — happy path", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildTestServer();
  });

  it("walks an audit through every state and produces a signed certificate", async () => {
    // 1. CREATE
    const create = await app.inject({
      method: "POST",
      url: "/v1/audits",
      payload: {
        property: VALID_PROPERTY,
        projectName: "Orion Raga",
        developerName: "VIRSA Developments",
      },
    });
    expect(create.statusCode).toBe(201);
    const created = create.json() as { auditId: string; status: string };
    expect(created.status).toBe("draft");
    expect(created.auditId).toBe(FIXED_AUDIT_ID);

    // 2. SUBMIT DATA
    const data = await app.inject({
      method: "PUT",
      url: `/v1/audits/${FIXED_AUDIT_ID}/data`,
      payload: VALID_DATA_PAYLOAD,
    });
    expect(data.statusCode).toBe(200);
    expect((data.json() as { status: string }).status).toBe("data-submitted");

    // 3. PUBLISH
    const pub = await app.inject({
      method: "POST",
      url: `/v1/audits/${FIXED_AUDIT_ID}/publish`,
    });
    expect(pub.statusCode).toBe(200);
    const cert = pub.json() as {
      content: { trustScore: number; grade: string; certificateId: string };
      envelope: { contentHash: string; signature: string; issuerKeyId: string };
    };
    // Every dev runner returns pass for this fixture → 1000 / Grade A.
    expect(cert.content.trustScore).toBe(1000);
    expect(cert.content.grade).toBe("A");
    expect(cert.envelope.contentHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(cert.envelope.signature).toMatch(/^0x[0-9a-f]{128}$/);
    expect(cert.envelope.issuerKeyId).toBe("test-issuer");

    // 4. FETCH STATE
    const get = await app.inject({
      method: "GET",
      url: `/v1/audits/${FIXED_AUDIT_ID}`,
    });
    expect(get.statusCode).toBe(200);
    const summary = get.json() as { status: string; trustScore: number; certificateId: string };
    expect(summary.status).toBe("published");
    expect(summary.trustScore).toBe(1000);
    expect(summary.certificateId).toBe(cert.content.certificateId);

    // 5. FETCH PUBLISHED CERT BY ID
    const pubCert = await app.inject({
      method: "GET",
      url: `/v1/certificates/${cert.content.certificateId}`,
    });
    expect(pubCert.statusCode).toBe(200);
    expect((pubCert.json() as { envelope: { contentHash: string } }).envelope.contentHash).toBe(
      cert.envelope.contentHash,
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Naming-discipline + validation tests
// ─────────────────────────────────────────────────────────────────────────────

describe("audit lifecycle — validation", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildTestServer();
  });

  it("rejects unknown fields in the create body (.strict() in action)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/audits",
      payload: {
        property: VALID_PROPERTY,
        projectName: "Orion Raga",
        developerName: "VIRSA Developments",
        sneaky_extra_field: "should be rejected",
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejects snake_case field names that look like camelCase typos", async () => {
    // "developer_name" instead of "developerName" — the kind of thing that
    // would silently work without strict() and produce undefined downstream.
    const res = await app.inject({
      method: "POST",
      url: "/v1/audits",
      payload: {
        property: VALID_PROPERTY,
        project_name: "Orion Raga",
        developer_name: "VIRSA Developments",
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it("404s an unknown audit id", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/audits/00000000-0000-4000-8000-000000000000",
    });
    expect(res.statusCode).toBe(404);
  });

  it("404s an unknown certificate id", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/certificates/PLG-KA-2026-NEVER-MINTED",
    });
    expect(res.statusCode).toBe(404);
  });

  it("409s publish if no data has been submitted", async () => {
    const create = await app.inject({
      method: "POST",
      url: "/v1/audits",
      payload: {
        property: VALID_PROPERTY,
        projectName: "Orion Raga",
        developerName: "VIRSA Developments",
      },
    });
    const auditId = (create.json() as { auditId: string }).auditId;
    const pub = await app.inject({
      method: "POST",
      url: `/v1/audits/${auditId}/publish`,
    });
    expect(pub.statusCode).toBe(409);
    expect((pub.json() as { error: { code: string } }).error.code).toBe("no-data-submitted");
  });

  it("publish is idempotent — second call returns the same cert", async () => {
    await app.inject({
      method: "POST",
      url: "/v1/audits",
      payload: {
        property: VALID_PROPERTY,
        projectName: "Orion Raga",
        developerName: "VIRSA Developments",
      },
    });
    await app.inject({
      method: "PUT",
      url: `/v1/audits/${FIXED_AUDIT_ID}/data`,
      payload: VALID_DATA_PAYLOAD,
    });
    const pub1 = await app.inject({
      method: "POST",
      url: `/v1/audits/${FIXED_AUDIT_ID}/publish`,
    });
    const pub2 = await app.inject({
      method: "POST",
      url: `/v1/audits/${FIXED_AUDIT_ID}/publish`,
    });
    expect(pub1.statusCode).toBe(200);
    expect(pub2.statusCode).toBe(200);
    expect(pub1.body).toBe(pub2.body);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Health
// ─────────────────────────────────────────────────────────────────────────────

describe("/v1/health", () => {
  it("returns ok", async () => {
    const app = await buildTestServer();
    const res = await app.inject({ method: "GET", url: "/v1/health" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { status: string };
    expect(body.status).toBe("ok");
  });
});
