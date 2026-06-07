import type { PropertyIdentifier } from "@propertyledger/core";
import { beforeEach, describe, expect, it } from "vitest";
import { isProvisionalUlpin } from "./format.js";
import {
  MemoryUlpinResolver,
  UlpinConflictError,
  type UlpinResolver,
} from "./resolver.js";

const CANONICAL = "KA29012345678X";
const KHATA: PropertyIdentifier = {
  kind: "legacy",
  stateCode: "KA",
  legacy: { khata: "BBMP-12345" },
};
const SURVEY: PropertyIdentifier = {
  kind: "legacy",
  stateCode: "KA",
  legacy: { surveyNumber: "125/2A" },
};
const KHATA_AND_SURVEY: PropertyIdentifier = {
  kind: "legacy",
  stateCode: "KA",
  legacy: { khata: "BBMP-12345", surveyNumber: "125/2A" },
};

describe("MemoryUlpinResolver", () => {
  let resolver: UlpinResolver;

  beforeEach(() => {
    resolver = new MemoryUlpinResolver();
  });

  describe("lookup", () => {
    it("returns null for an unknown identifier", async () => {
      expect(await resolver.lookup(KHATA)).toBeNull();
    });

    it("returns the registered ULPIN for a known khata", async () => {
      await resolver.register({
        ulpin: CANONICAL,
        stateCode: "KA",
        legacyIdentifiers: { khata: "BBMP-12345" },
      });
      expect(await resolver.lookup(KHATA)).toBe(CANONICAL);
    });

    it("looks up by canonical ULPIN after registration", async () => {
      await resolver.register({ ulpin: CANONICAL, stateCode: "KA" });
      expect(await resolver.lookup({ kind: "ulpin", ulpin: CANONICAL })).toBe(CANONICAL);
    });

    it("normalizes display-form input on lookup", async () => {
      await resolver.register({ ulpin: CANONICAL, stateCode: "KA" });
      expect(await resolver.lookup({ kind: "ulpin", ulpin: "ka-29-01-2345678x" })).toBe(CANONICAL);
    });
  });

  describe("resolveOrIssueProvisional", () => {
    it("issues a provisional ULPIN when nothing is registered", async () => {
      const ulpin = await resolver.resolveOrIssueProvisional(KHATA);
      expect(isProvisionalUlpin(ulpin)).toBe(true);
    });

    it("is idempotent — same input twice returns same ULPIN", async () => {
      const a = await resolver.resolveOrIssueProvisional(KHATA);
      const b = await resolver.resolveOrIssueProvisional(KHATA);
      expect(a).toBe(b);
    });

    it("returns the existing canonical when one is registered", async () => {
      await resolver.register({
        ulpin: CANONICAL,
        stateCode: "KA",
        legacyIdentifiers: { khata: "BBMP-12345" },
      });
      const got = await resolver.resolveOrIssueProvisional(KHATA);
      expect(got).toBe(CANONICAL);
    });

    it("trusts and records a previously-unseen canonical ULPIN", async () => {
      const got = await resolver.resolveOrIssueProvisional({
        kind: "ulpin",
        ulpin: CANONICAL,
      });
      expect(got).toBe(CANONICAL);
      expect(await resolver.lookup({ kind: "ulpin", ulpin: CANONICAL })).toBe(CANONICAL);
    });
  });

  describe("register", () => {
    it("returns the normalized ULPIN", async () => {
      const got = await resolver.register({ ulpin: "ka-29-01-2345678x", stateCode: "KA" });
      expect(got).toBe(CANONICAL);
    });

    it("indexes multiple legacy identifiers to one ULPIN", async () => {
      await resolver.register({
        ulpin: CANONICAL,
        stateCode: "KA",
        legacyIdentifiers: { khata: "BBMP-12345", surveyNumber: "125/2A" },
      });
      expect(await resolver.lookup(KHATA)).toBe(CANONICAL);
      expect(await resolver.lookup(SURVEY)).toBe(CANONICAL);
      expect(await resolver.lookup(KHATA_AND_SURVEY)).toBe(CANONICAL);
    });

    it("is idempotent — re-registering the same mapping is a no-op", async () => {
      await resolver.register({
        ulpin: CANONICAL,
        stateCode: "KA",
        legacyIdentifiers: { khata: "BBMP-12345" },
      });
      // No throw on re-register.
      await resolver.register({
        ulpin: CANONICAL,
        stateCode: "KA",
        legacyIdentifiers: { khata: "BBMP-12345" },
      });
      expect(await resolver.lookup(KHATA)).toBe(CANONICAL);
    });

    it("throws UlpinConflictError when a legacy id is remapped", async () => {
      await resolver.register({
        ulpin: CANONICAL,
        stateCode: "KA",
        legacyIdentifiers: { khata: "BBMP-12345" },
      });
      const OTHER = "KA29099999999X";
      await expect(
        resolver.register({
          ulpin: OTHER,
          stateCode: "KA",
          legacyIdentifiers: { khata: "BBMP-12345" },
        }),
      ).rejects.toBeInstanceOf(UlpinConflictError);
    });
  });
});
