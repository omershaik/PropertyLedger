import {
  METHODOLOGY_V1_0,
  type CheckRunnerFn,
  type CheckRunnerRegistry,
} from "@propertyledger/core";

/**
 * Hardcoded runner registry for the V1.0 example methodology.
 *
 * These runners exercise the actual `CheckRunnerContext` (not just `() => pass`)
 * so an audit's score depends on what's actually in the property's data.
 *
 * IMPORTANT: this registry pairs with the EXAMPLE-ONLY checks in
 * `METHODOLOGY_V1_0`. When the production 47-check catalog lands, the
 * checks AND their runners must change in lockstep. The pipeline's
 * `MissingCheckRunnerError` enforces this — adding a check without a runner
 * fails fast.
 */

export function createDevRunners(): CheckRunnerRegistry {
  const map = new Map<string, CheckRunnerFn>();

  map.set("T-001", async (ctx) => ({
    result: ctx.titleChain.length >= 1 ? "pass" : "fail",
    notes: `${String(ctx.titleChain.length)} title-chain entries observed`,
  }));

  map.set("T-002", async (ctx) => {
    // Pass when the most recent title transfer is a sale (vs gift/will/etc.).
    const last = ctx.titleChain[ctx.titleChain.length - 1];
    return {
      result: last?.acquisitionType === "sale" ? "pass" : "partial",
      notes: last?.acquisitionType ? `most recent acquisition: ${last.acquisitionType}` : "no title chain",
    };
  });

  map.set("E-001", async (ctx) => {
    const active = ctx.encumbrances.filter((e) => !e.isReleased);
    return {
      result: active.length === 0 ? "pass" : "fail",
      notes: `${String(active.length)} active encumbrances`,
    };
  });

  map.set("E-002", async (ctx) => {
    const pending = ctx.litigation.filter((l) => l.status === "pending" && l.impact !== "low");
    return {
      result: pending.length === 0 ? "pass" : "fail",
      notes: `${String(pending.length)} pending high/medium-impact cases`,
    };
  });

  map.set("R-001", async (ctx) => ({
    result: ctx.rera.some((r) => r.status === "active") ? "pass" : "fail",
    notes: ctx.rera[0]?.registrationNumber ?? "no RERA registration found",
  }));

  map.set("L-001", async (ctx) => ({
    result: ctx.approvals.some(
      (a) => a.approvalType === "land-use-conversion" && !a.isRevoked,
    )
      ? "pass"
      : "fail",
  }));

  map.set("P-001", async (ctx) => {
    const flagged = ctx.promoter.some((p) => p.flags.length > 0);
    return {
      result: flagged ? "fail" : "pass",
      notes: flagged ? "promoter has at least one flag" : "no promoter flags",
    };
  });

  map.set("V-001", async () => ({
    result: "pass",
    notes: "physical verification (operator attestation, dev stub)",
  }));

  return map;
}

// Sanity check at module load: every example-only check in V1.0 has a runner.
// This is the canonical "what runners must exist" guard.
{
  const registry = createDevRunners();
  for (const c of METHODOLOGY_V1_0.checks) {
    if (!registry.has(c.id)) {
      throw new Error(
        `createDevRunners() is missing a runner for ${c.id} — every example-only check in METHODOLOGY_V1_0 must have one.`,
      );
    }
  }
}
