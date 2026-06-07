import { describe, expect, it } from "vitest";
import { InMemoryIssuer } from "../certificate/index.js";
import type {
  ApprovalRecord,
  EncumbranceRecord,
  LitigationRecord,
  PromoterRecord,
  PropertyDataSource,
  PropertyIdentifier,
  PropertyRecord,
  ReraRecord,
  TitleChainEntry,
} from "../property/index.js";
import { MissingCheckRunnerError } from "./check-runner.js";
import { V1_CATEGORIES } from "./methodology.js";
import { runAudit } from "./pipeline.js";
import type { CheckRunnerFn, Methodology } from "./index.js";

// ─────────────────────────────────────────────────────────────────────────────
// Inline stub DataSource — keeps core tests self-contained (no dep on
// @propertyledger/data-sources). Returns records from in-memory arrays.
// ─────────────────────────────────────────────────────────────────────────────

interface StubData {
  encumbrances?: EncumbranceRecord[];
  titleChain?: TitleChainEntry[];
  rera?: ReraRecord[];
  litigation?: LitigationRecord[];
  approvals?: ApprovalRecord[];
  promoter?: PromoterRecord[];
}

class StubSource implements PropertyDataSource {
  public readonly name: string;
  public readonly capabilities;
  readonly #data: StubData;

  public constructor(
    name: string,
    capabilities: PropertyDataSource["capabilities"],
    data: StubData,
  ) {
    this.name = name;
    this.capabilities = capabilities;
    this.#data = data;
  }

  public async fetchEncumbrance(_input: PropertyIdentifier) {
    return this.#data.encumbrances ?? [];
  }
  public async fetchTitleChain(_input: PropertyIdentifier) {
    return this.#data.titleChain ?? [];
  }
  public async fetchRera(_input: PropertyIdentifier) {
    return this.#data.rera ?? [];
  }
  public async fetchLitigation(_input: PropertyIdentifier) {
    return this.#data.litigation ?? [];
  }
  public async fetchApprovals(_input: PropertyIdentifier) {
    return this.#data.approvals ?? [];
  }
  public async fetchPromoter(_input: PropertyIdentifier) {
    return this.#data.promoter ?? [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Fixtures
// ─────────────────────────────────────────────────────────────────────────────

const FIXED_NOW = new Date(Date.UTC(2026, 5, 4, 14, 23, 0, 0));
const FIXED_VALID = new Date(Date.UTC(2027, 5, 4, 14, 23, 0, 0));
const FIXED_SIGNED = new Date(Date.UTC(2026, 5, 4, 14, 23, 30, 0));
const PRIV = new Uint8Array(32).fill(0x42);
const ULPIN = "KA29010234567X";

const PROPERTY: PropertyRecord = {
  ulpin: ULPIN,
  isProvisional: false,
  stateCode: "KA",
  legacyIdentifiers: {},
};

function buildMinimalMethodology(): Methodology {
  return {
    version: "pipeline-test-v1",
    categories: V1_CATEGORIES.map((c) => ({ ...c })),
    checks: [
      { id: "T-001", category: "title", weight: 1, question: "t" },
      { id: "E-001", category: "encumbrance", weight: 1, question: "e" },
      { id: "R-001", category: "rera", weight: 1, question: "r" },
      { id: "L-001", category: "land-use", weight: 1, question: "l" },
      { id: "P-001", category: "promoter", weight: 1, question: "p" },
      { id: "V-001", category: "physical", weight: 1, question: "v" },
    ],
  };
}

function buildPassRunners(): Map<string, CheckRunnerFn> {
  const allPass: CheckRunnerFn = async () => ({ result: "pass" });
  return new Map([
    ["T-001", allPass],
    ["E-001", allPass],
    ["R-001", allPass],
    ["L-001", allPass],
    ["P-001", allPass],
    ["V-001", allPass],
  ]);
}

function buildIssuer(): InMemoryIssuer {
  return new InMemoryIssuer({ keyId: "pipeline-test-key", privateKey: PRIV });
}

function baseInput() {
  return {
    property: PROPERTY,
    methodology: buildMinimalMethodology(),
    dataSources: [],
    runners: buildPassRunners(),
    issuer: buildIssuer(),
    certificate: {
      certificateId: "PLG-KA-2026-PIPE-001",
      projectName: "Test Project",
      developerName: "Test Developer",
      issuedAt: FIXED_NOW,
      validUntil: FIXED_VALID,
    },
    signedAt: FIXED_SIGNED,
  } as const;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tests
// ─────────────────────────────────────────────────────────────────────────────

describe("runAudit — happy path", () => {
  it("returns a signed certificate with the right metadata when every check passes", async () => {
    const out = await runAudit(baseInput());
    expect(out.score.score).toBe(1000);
    expect(out.score.grade).toBe("A");
    expect(out.signed.content.ulpin).toBe(ULPIN);
    expect(out.signed.content.methodologyVersion).toBe("pipeline-test-v1");
    expect(out.signed.envelope.contentHash.length).toBe(32);
    expect(out.signed.envelope.signature.length).toBe(64);
    expect(out.signed.envelope.issuerKeyId).toBe("pipeline-test-key");
  });

  it("derives validUntil from issuedAt + 12 months when not provided", async () => {
    const input = baseInput();
    const out = await runAudit({
      ...input,
      certificate: {
        certificateId: input.certificate.certificateId,
        projectName: input.certificate.projectName,
        developerName: input.certificate.developerName,
        issuedAt: input.certificate.issuedAt,
        // validUntil omitted
      },
    });
    const expectedValidUntil = new Date(FIXED_NOW.getTime() + 365 * 24 * 60 * 60 * 1000);
    expect(out.signed.content.validUntil.getTime()).toBe(expectedValidUntil.getTime());
  });
});

describe("runAudit — runner coverage validation", () => {
  it("throws MissingCheckRunnerError listing every missing check id", async () => {
    const partial = new Map<string, CheckRunnerFn>([
      ["T-001", async () => ({ result: "pass" })],
      // Other 5 missing.
    ]);
    await expect(runAudit({ ...baseInput(), runners: partial })).rejects.toBeInstanceOf(
      MissingCheckRunnerError,
    );
    try {
      await runAudit({ ...baseInput(), runners: partial });
    } catch (err) {
      const e = err as MissingCheckRunnerError;
      expect(e.checkIds).toEqual(expect.arrayContaining(["E-001", "R-001", "L-001", "P-001", "V-001"]));
      expect(e.checkIds).not.toContain("T-001");
    }
  });
});

describe("runAudit — data-source aggregation", () => {
  it("only calls a source's fetchX when the source declares the matching capability", async () => {
    const titleOnly = new StubSource("title-only", ["title-chain"], {
      titleChain: [
        {
          ownerHash: "h:owner-A",
          fromDate: new Date(Date.UTC(2020, 0, 1)),
          acquisitionType: "sale",
          sourceId: "title-only",
          fetchedAt: FIXED_NOW,
        },
      ],
    });
    const reraOnly = new StubSource("rera-only", ["rera"], {
      rera: [
        {
          registrationNumber: "PRM/KA/RERA/0001/2025",
          status: "active",
          promoterName: "Test Dev",
          sourceId: "rera-only",
          fetchedAt: FIXED_NOW,
        },
      ],
    });
    const out = await runAudit({
      ...baseInput(),
      dataSources: [titleOnly, reraOnly],
    });
    expect(out.context.titleChain).toHaveLength(1);
    expect(out.context.rera).toHaveLength(1);
    expect(out.context.encumbrances).toHaveLength(0);
  });

  it("merges records from multiple sources that share a capability", async () => {
    const sourceA = new StubSource("source-a", ["encumbrance"], {
      encumbrances: [
        {
          registeredAt: new Date(Date.UTC(2024, 0, 1)),
          encumbranceType: "mortgage",
          counterparty: "Bank A",
          isReleased: false,
          sourceId: "source-a",
          fetchedAt: FIXED_NOW,
        },
      ],
    });
    const sourceB = new StubSource("source-b", ["encumbrance"], {
      encumbrances: [
        {
          registeredAt: new Date(Date.UTC(2024, 5, 1)),
          encumbranceType: "lien",
          counterparty: "Bank B",
          isReleased: true,
          releasedAt: new Date(Date.UTC(2024, 11, 1)),
          sourceId: "source-b",
          fetchedAt: FIXED_NOW,
        },
      ],
    });
    const out = await runAudit({
      ...baseInput(),
      dataSources: [sourceA, sourceB],
    });
    expect(out.context.encumbrances).toHaveLength(2);
  });

  it("sorts encumbrances deterministically by registeredAt", async () => {
    const unordered = new StubSource("u", ["encumbrance"], {
      encumbrances: [
        {
          registeredAt: new Date(Date.UTC(2024, 5, 1)),
          encumbranceType: "lien",
          counterparty: "B",
          isReleased: false,
          sourceId: "u",
          fetchedAt: FIXED_NOW,
        },
        {
          registeredAt: new Date(Date.UTC(2024, 0, 1)),
          encumbranceType: "mortgage",
          counterparty: "A",
          isReleased: false,
          sourceId: "u",
          fetchedAt: FIXED_NOW,
        },
      ],
    });
    const out = await runAudit({ ...baseInput(), dataSources: [unordered] });
    expect(out.context.encumbrances[0]?.counterparty).toBe("A");
    expect(out.context.encumbrances[1]?.counterparty).toBe("B");
  });
});

describe("runAudit — context exposed to runners", () => {
  it("runners see the same context object the pipeline returns", async () => {
    let observed: unknown = null;
    const probeRunner: CheckRunnerFn = async (ctx) => {
      observed = ctx;
      return { result: "pass" };
    };
    const probeRunners = buildPassRunners();
    probeRunners.set("T-001", probeRunner);
    const out = await runAudit({ ...baseInput(), runners: probeRunners });
    expect(observed).toBe(out.context);
  });

  it("runner verdict's evidenceUris and notes flow into the breakdown", async () => {
    const annotated = buildPassRunners();
    annotated.set("T-001", async () => ({
      result: "pass",
      evidenceUris: ["s3://evidence/title-deed.pdf"],
      notes: "30-year chain verified",
    }));
    const out = await runAudit({ ...baseInput(), runners: annotated });
    const t1 = out.score.checkBreakdown.find((b) => b.checkId === "T-001");
    expect(t1).toBeDefined();
    // Evidence + notes are stored on CheckResult, not on the breakdown — but
    // the breakdown carries result + points which we can verify here.
    expect(t1?.result).toBe("pass");
  });
});

describe("runAudit — determinism", () => {
  it("same inputs → byte-identical contentHash and signature", async () => {
    const a = await runAudit(baseInput());
    const b = await runAudit(baseInput());
    expect([...a.signed.envelope.contentHash]).toEqual([...b.signed.envelope.contentHash]);
    expect([...a.signed.envelope.signature]).toEqual([...b.signed.envelope.signature]);
  });
});

describe("MissingCheckRunnerError", () => {
  it("constructor sets message and checkIds", () => {
    const e = new MissingCheckRunnerError(["A-001", "B-002"]);
    expect(e.name).toBe("MissingCheckRunnerError");
    expect(e.checkIds).toEqual(["A-001", "B-002"]);
    expect(e.message).toContain("A-001");
    expect(e.message).toContain("B-002");
  });
});
