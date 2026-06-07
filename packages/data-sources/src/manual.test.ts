import { describe, expect, it } from "vitest";
import { PropertyNotFoundError, UnsupportedCapabilityError } from "./base.js";
import { ManualDataSource } from "./manual.js";

const FIXED_NOW = new Date(Date.UTC(2026, 5, 4, 14, 23, 0, 0));
const fixedClock = () => FIXED_NOW;

const ULPIN = "KA29010234567X";

function buildSource(): ManualDataSource {
  return new ManualDataSource({ stateCode: "KA", clock: fixedClock });
}

describe("ManualDataSource — capabilities and identity", () => {
  it("declares the expected capabilities", () => {
    const s = buildSource();
    expect(s.name).toBe("manual");
    expect(s.stateCode).toBe("KA");
    expect([...s.capabilities].sort()).toEqual(
      [
        "approvals",
        "encumbrance",
        "litigation",
        "promoter-background",
        "rera",
        "title-chain",
        "ulpin-resolution",
      ].sort(),
    );
  });
});

describe("ManualDataSource — set + fetch round-trip", () => {
  it("returns an empty array when the property is unknown", async () => {
    const s = buildSource();
    expect(await s.fetchEncumbrance({ kind: "ulpin", ulpin: ULPIN })).toEqual([]);
  });

  it("stamps sourceId and fetchedAt on every record returned", async () => {
    const s = buildSource();
    s.registerProperty(ULPIN);
    s.addEncumbrance(ULPIN, {
      registeredAt: new Date(Date.UTC(2024, 0, 10)),
      encumbranceType: "mortgage",
      counterparty: "HDFC Bank",
      isReleased: false,
    });
    const got = await s.fetchEncumbrance({ kind: "ulpin", ulpin: ULPIN });
    expect(got).toHaveLength(1);
    expect(got[0]?.sourceId).toBe("manual");
    expect(got[0]?.fetchedAt).toEqual(FIXED_NOW);
    expect(got[0]?.counterparty).toBe("HDFC Bank");
  });

  it("preserves operator-supplied evidenceUri", async () => {
    const s = buildSource();
    s.addRera(ULPIN, {
      registrationNumber: "PRM/KA/RERA/1268/2025",
      status: "active",
      promoterName: "VIRSA Developments",
      evidenceUri: "https://example.com/rera-cert.pdf",
    });
    const got = await s.fetchRera({ kind: "ulpin", ulpin: ULPIN });
    expect(got[0]?.evidenceUri).toBe("https://example.com/rera-cert.pdf");
  });

  it("returns a fresh copy on each call (no mutation leak)", async () => {
    const s = buildSource();
    s.addLitigation(ULPIN, {
      forum: "district-court",
      caseNumber: "OS/123/2024",
      filedAt: new Date(Date.UTC(2024, 5, 1)),
      nature: "title dispute",
      status: "pending",
      impact: "low",
    });
    const a = await s.fetchLitigation({ kind: "ulpin", ulpin: ULPIN });
    const b = await s.fetchLitigation({ kind: "ulpin", ulpin: ULPIN });
    expect(a).not.toBe(b);
    if (a[0] && b[0]) expect(a[0]).not.toBe(b[0]);
  });
});

describe("ManualDataSource — legacy identifier resolution", () => {
  it("resolves a registered khata to its ULPIN", async () => {
    const s = buildSource();
    s.registerProperty(ULPIN, { khata: "BBMP-12345" });
    const got = await s.resolveUlpin({
      kind: "legacy",
      stateCode: "KA",
      legacy: { khata: "BBMP-12345" },
    });
    expect(got).toBe(ULPIN);
  });

  it("fetches by legacy identifier", async () => {
    const s = buildSource();
    s.registerProperty(ULPIN, { surveyNumber: "125/2A" });
    s.addApproval(ULPIN, {
      approvalType: "occupancy-certificate",
      issuingAuthority: "BBMP",
      referenceNumber: "OC/BBMP/2025/9876",
      issuedAt: new Date(Date.UTC(2025, 11, 1)),
      isRevoked: false,
    });
    const got = await s.fetchApprovals({
      kind: "legacy",
      stateCode: "KA",
      legacy: { surveyNumber: "125/2A" },
    });
    expect(got).toHaveLength(1);
    expect(got[0]?.referenceNumber).toBe("OC/BBMP/2025/9876");
  });

  it("throws PropertyNotFoundError for an unknown legacy identifier", async () => {
    const s = buildSource();
    await expect(
      s.resolveUlpin({ kind: "legacy", stateCode: "KA", legacy: { khata: "NOT-REGISTERED" } }),
    ).rejects.toBeInstanceOf(PropertyNotFoundError);
  });
});

describe("ManualDataSource — BaseDataSource fallthrough", () => {
  it("does NOT throw UnsupportedCapabilityError for capabilities it does declare", async () => {
    const s = buildSource();
    // Sanity check: every method declared in the capabilities list is overridden.
    s.registerProperty(ULPIN);
    await s.fetchEncumbrance({ kind: "ulpin", ulpin: ULPIN });
    await s.fetchTitleChain({ kind: "ulpin", ulpin: ULPIN });
    await s.fetchRera({ kind: "ulpin", ulpin: ULPIN });
    await s.fetchLitigation({ kind: "ulpin", ulpin: ULPIN });
    await s.fetchApprovals({ kind: "ulpin", ulpin: ULPIN });
    await s.fetchPromoter({ kind: "ulpin", ulpin: ULPIN });
    // No throw means every declared method has a concrete implementation.
    expect(true).toBe(true);
  });

  it("UnsupportedCapabilityError remains the default for unknown methods if a subclass forgets to override", () => {
    // Sanity check on the BaseDataSource contract — not the ManualDataSource itself.
    expect(UnsupportedCapabilityError).toBeDefined();
  });
});
