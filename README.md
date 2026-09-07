<h1 align="center">🏛️ PropertyLedger</h1>
<p align="center"><b>A transparent legal and title review workflow for property projects.</b><br>
<i>Model review evidence, calculate an explainable score, preserve human approval, and issue a publicly verifiable certificate.</i></p>

<p align="center">
  <img src="https://img.shields.io/badge/status-MVP-blue">
  <img src="https://img.shields.io/badge/stack-Turborepo%20%C2%B7%20Next.js%20%C2%B7%20Fastify%20%C2%B7%20Drizzle-success">
  <img src="https://img.shields.io/badge/chain-Polygon%20%2B%20Avalanche%20subnet-7B3FE4">
</p>

---

## The problem

In emerging real-estate markets, buyers and partners can't easily tell a clean project from a risky one — title disputes, missing approvals, and opaque developers are common, and there's no credit-score equivalent for a *project*. PropertyLedger gives developers a way to **prove trust**: an independent audit, a transparent score, and a certificate anyone can verify.

## What it does

- Models a legal and title review framework designed around 47 evidence points.
- Produces an explainable score and a public, shareable certificate.
- Preserves human approval and audit events for high risk decisions.
- Includes prototype contracts for certificate anchoring and verification.

## Product and architecture decisions

The architecture deliberately abstracts data sources so registry integrations, manual review, and document extraction can share the same domain model. Scoring remains deterministic and explainable. Legal judgment is treated as an approval step, not delegated to an automated score.

> Shaped by direct real estate operating work at CodeSpellStudio. Mohammed Omer Shaik led the product workflow, domain model, architecture, implementation, and validation using AI assisted development tools.

## Architecture

| Path | What lives here |
| --- | --- |
| `apps/web` | Next.js 15 — developer dashboard + public verification page |
| `apps/api` | Fastify API + BullMQ workers (audit pipeline, anchoring, doc fetching) |
| `packages/core` | Pure domain types and logic. No I/O, no frameworks. |
| `packages/data-sources` | Pluggable `DataSource` interface + per-source implementations |
| `packages/db` | Drizzle ORM schemas, migrations, typed client |
| `contracts/` | Foundry project: the Solidity contracts (on-chain anchoring) |
| `docs/` | Architecture decision records, audit framework, runbooks |

## Tech stack
`Turborepo` · `Next.js 15` · `Fastify` · `Drizzle ORM` · `PostgreSQL` · `BullMQ/Redis` · `Solidity`/`Foundry` · `Polygon` + `Avalanche subnet` · strict `TypeScript`

## Prerequisites
- **Node.js 20 LTS** (`nvm install` from repo root — there's an `.nvmrc`)
- **pnpm 10+** (`npm install -g pnpm`)
- **Foundry** (smart-contracts workspace) — [getfoundry.sh](https://getfoundry.sh)
- **PostgreSQL 16+** (for `packages/db` migrations)

## Setup

```bash
cp .env.example .env          # fill DATABASE_URL, RPC URLs, etc.
pnpm install

pnpm dev                      # Next.js + Fastify + watchers in parallel
# or a single workspace:
pnpm --filter @propertyledger/web dev
pnpm --filter @propertyledger/api dev
```

## Common scripts
```bash
pnpm dev | build | typecheck | lint | test | format
```

## Status
MVP. The public repository contains the review workflow, deterministic scoring, API and web layers, tests, audit events, certificate logic, and prototype contracts. The checked in methodology intentionally uses an example-only subset of legal checks. A production catalog requires counsel review and verified registry integrations.

## Repository use
This repository is public for portfolio review. No reuse license is granted.
