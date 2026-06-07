# ADR 0001 — Monorepo tooling and TypeScript-first stack

**Date:** 2026-04-25
**Status:** Accepted
**Context owner:** Mohammed Omer Shaik

## Decision

PropertyLedger is a pnpm workspace orchestrated by Turborepo, with TypeScript strict mode applied uniformly across `apps/*` and `packages/*`. Internal packages export TypeScript source directly (no per-package build step); the consuming app (Next.js, `tsx`) compiles on demand. Shared types and ESLint/Prettier configs live at the repo root.

## Why

- **Single language end-to-end** — TypeScript everywhere lets us share `PropertyEvent`, `PropertyRecord`, `DataSource`, and Zod schemas between Fastify routes and Next.js Server Components without serialisation friction.
- **pnpm + Turborepo** is the dominant modern monorepo stack: fast installs (content-addressable store), strict peer-dependency resolution, and pluggable task graph caching. Yarn workspaces are functional but lag on monorepo-specific UX; npm workspaces are still rough.
- **Source-as-exports** removes a class of "did you rebuild the package?" bugs from the dev loop. The trade-off is that downstream apps must include workspace packages in their `transpilePackages` list (Next.js) or use a runtime that handles TS (`tsx`).

## Alternatives considered

- **Nx instead of Turborepo** — heavier, more opinionated, more powerful. Premature for an MVP-stage codebase.
- **Per-package `tsc` build step** — more orthodox but adds friction in dev. We can introduce per-package builds later if any of these packages get published externally.
- **Yarn 4 with PnP** — strict, fast, modern, but its non-`node_modules` install layout fights some tooling we'll need (Foundry, Drizzle Kit, certain Next.js plugins).

## Consequences

- Every new internal package must declare its `exports` map pointing at `./src/index.ts` (or specific submodules), set `"type": "module"`, and depend on workspace siblings via `"workspace:*"`.
- The Next.js app must list new internal packages in `next.config.mjs` → `transpilePackages`.
- Smart contracts live outside the TS toolchain entirely (Foundry has its own toolchain) and are not part of the pnpm workspace graph.
