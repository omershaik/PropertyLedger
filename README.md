<h1 align="center">🏛️ PropertyLedger</h1>
<p align="center"><b>Trust infrastructure for real estate — "CIBIL for property, but for projects."</b><br>
<i>Audit a development against a 47-point legal/title checklist, score it 0–1000, and issue a publicly verifiable, tamper-proof certificate.</i></p>

<p align="center">
  <img src="https://img.shields.io/badge/status-MVP-blue">
  <img src="https://img.shields.io/badge/stack-Turborepo%20%C2%B7%20Next.js%20%C2%B7%20Fastify%20%C2%B7%20Drizzle-success">
  <img src="https://img.shields.io/badge/chain-Polygon%20%2B%20Avalanche%20subnet-7B3FE4">
  <img src="https://img.shields.io/badge/license-Proprietary-lightgrey">
</p>

---

## The problem

In emerging real-estate markets, buyers and partners can't easily tell a clean project from a risky one — title disputes, missing approvals, and opaque developers are common, and there's no credit-score equivalent for a *project*. PropertyLedger gives developers a way to **prove trust**: an independent audit, a transparent score, and a certificate anyone can verify.

## What it does

- Audits a project against a **47-point legal/title checklist**.
- Produces a **Trust Score (0–1000)** and a public, shareable certificate.
- **Anchors each certificate on-chain** (Polygon mainnet) so it's tamper-proof; full audit data lives on a permissioned Avalanche subnet, keyed on the property's ULPIN.
- The product never says "blockchain" to end users — just "tamper-proof," "verifiable," "permanent record."

## Why it's interesting (and Dubai-relevant)

The architecture deliberately **abstracts data sources** so the product stays valid both today (fragmented registries, manual/OCR data) and tomorrow, when land records move on-chain. That's the exact direction Dubai is already going — **on-chain title deeds and Dubai Land Department (DLD) open-data verification** — so the same design transplants directly to the UAE market.

> Built by a real-estate operator (co-founder of a development company) using AI coding tools (Claude Code, Cursor, Codex, Gemini) — domain knowledge + AI product building.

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
MVP — single-state (Karnataka) scope, with a named pilot development as customer zero.

## License
Currently Proprietary © PropertyLedger Tech Pvt Ltd. *(If you want others to reuse it, switch to MIT — otherwise keep it source-available for portfolio viewing.)*
