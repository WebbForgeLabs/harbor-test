# 01 — Monorepo & Core Architecture

> This document details the workspace topology, module boundary enforcement, code-size guardrails, and architectural decision lineage shared by `gestao-veiculos` and `clinica-app`.

---

## 1. Why an Nx Monorepo with Split Web and API Apps

Both repositories converge on the same top-level architecture, codified in `gestao-veiculos/docs/adr/0011-web-e-api-separados.md` and `0013-nx-monorepo.md`, and inherited directly by `clinica-app/docs/adr/0001-stack-herdada.md`:

- **Why split `apps/web` (Next.js) and `apps/api` (Fastify)?**
  - Early `gestao-veiculos` prototypes (`ADR-0007`, superseded) placed UI, session, and webhooks inside Next.js API routes. That was superseded by `ADR-0011` because a dedicated Fastify API isolates server secrets, handles long-running HTTP/SSE connections and payment webhooks reliably, enables independent container scaling, and exposes a stable contract testable via `app.inject()` without booting Next.js.
  - Trade-off accepted: two deployments (Vercel + Docker host) and explicit BFF/cookie/CORS design.
- **Why Nx `20.8.0` over Turborepo or loose workspace folders?**
  - Chosen in `ADR-0013` specifically for **tag-based static module boundary enforcement** (`@nx/eslint-plugin`) and per-project targets (`project.json`) while sharing TypeScript contracts (`libs/api-contracts`) and pure domain logic (`libs/domain`) without publishing internal npm packages.
  - Note: Neither repo runs `lint` or `typecheck` as Nx targets — both invoke `eslint apps libs --max-warnings 0` and `tsc -p ... --noEmit` directly from root `package.json`, while Nx provides the project graph for `@nx/enforce-module-boundaries` and build/test caching (`nx.json`).

---

## 2. Workspace Layout & Path Aliases

Both repositories use a single root `package.json` (no per-app `package.json` duplication) and an identical `tsconfig.base.json` compiler configuration:

- **`compilerOptions`:** `target: "ES2022"`, `module: "ESNext"`, `moduleResolution: "bundler"`, `strict: true`, `isolatedModules: true`, `jsx: "preserve"`, `rootDir: "."`, `baseUrl: "."`.
- **Path Aliases (Boilerplate Template: `@<org>/<lib>`):**
  - `@<org>/domain` → `libs/domain/src/index.ts`
  - `@<org>/api-contracts` → `libs/api-contracts/src/index.ts`
  - `@<org>/db` → `libs/db/src/index.ts`
  - `@<org>/storage` → `libs/storage/src/index.ts`
  - `@<org>/billing` → `libs/billing/src/index.ts` *(optional SaaS billing module; present in `gestao-veiculos`, omitted in `clinica-app`)*

### Project Tags & Targets (`project.json`)

| Project | Path | Nx Tags | Targets |
| --- | --- | --- | --- |
| `domain` | `libs/domain` | `type:domain`, `scope:shared` | *(library — no targets)* |
| `api-contracts` | `libs/api-contracts` | `type:contract`, `scope:shared` | *(library — no targets)* |
| `db` | `libs/db` | `type:infra`, `scope:api` | *(library — no targets)* |
| `storage` | `libs/storage` | `type:infra`, `scope:api` | *(library — no targets)* |
| `billing` *(opt.)* | `libs/billing` | `type:infra`, `scope:api` | *(library — no targets)* |
| `api` | `apps/api` | `type:app`, `scope:api` | `serve` (`tsx watch`), `test` (`vitest`) |
| `web` | `apps/web` | `type:app`, `scope:web` | `dev` (`next dev -p ${PORT:-3001}`), `build` (`next build apps/web`) |

### `nx.json` Configuration

Identical byte-for-byte in both repos:

```json
{
  "namedInputs": {
    "default": ["{projectRoot}/**/*", "sharedGlobals"],
    "production": ["default"],
    "sharedGlobals": []
  },
  "targetDefaults": {
    "build": { "dependsOn": ["^build"], "cache": true },
    "test": { "cache": true }
  }
}
```

In CI, `NX_DAEMON=false` is set (`gestao-veiculos/.github/workflows/ci.yml`) to prevent orphaned background daemon processes in ephemeral runners, and `npm run lint` prefixes `npx nx show projects >/dev/null &&` to guarantee the Nx project graph is warm before ESLint evaluates boundaries.

---

## 3. Enforced Module Boundaries (ESLint 10 + `@nx/eslint-plugin`)

Architectural boundaries are **not** tribal knowledge — they are compiler-grade lint errors enforced on every PR via `eslint apps libs --max-warnings 0`.

### Dependency Graph

```mermaid
flowchart TD
  subgraph webLayer ["scope:web"]
    WebApp["apps/web (type:app)"]
  end

  subgraph sharedLayer ["scope:shared"]
    Contracts["libs/api-contracts (type:contract - zod only)"]
    Domain["libs/domain (type:domain - zero externals)"]
  end

  subgraph apiLayer ["scope:api"]
    ApiApp["apps/api (type:app)"]
    DbLib["libs/db (type:infra - pg)"]
    StorageLib["libs/storage (type:infra)"]
    BillingLib["libs/billing (type:infra)"]
  end

  WebApp -->|"allowed"| Contracts
  WebApp -->|"allowed"| Domain
  Contracts -->|"allowed"| Domain
  ApiApp -->|"allowed"| Contracts
  ApiApp -->|"allowed"| Domain
  ApiApp -->|"allowed"| DbLib
  ApiApp -->|"allowed"| StorageLib
  ApiApp -->|"allowed"| BillingLib
  DbLib -->|"allowed"| Domain
```

### Exact Constraint Rules (`eslint.config.mjs`)

| Source Tag | Allowed Internal Tags | External Package Rules |
| --- | --- | --- |
| `scope:shared` | `scope:shared` | *(governed by `type:*`)* |
| `scope:api` | `scope:api`, `scope:shared` | Unrestricted server packages (`pg`, `fastify`, `bcryptjs`, etc.) |
| `scope:web` | `scope:shared` only | **Explicitly bans** `pg`, `fastify`, `@fastify/*`, `bcryptjs` |
| `type:domain` | **None** (no libs) | **Zero external packages** in `src/` (`vitest` / `vitest/*` allowed only in `**/test/**`, `**/*.spec.test.ts`, `**/vitest.config.ts`) |
| `type:contract` | `scope:shared` | **Only `zod`** allowed externally |

### Why These Boundaries Matter

1. **Zero accidental backend leakage into the browser bundle:** `apps/web` cannot import `libs/db`, `pg`, `fastify`, or `bcryptjs`.
2. **Framework-free domain:** `libs/domain` cannot import Zod, Fastify, React, or `pg`. Business rules remain pure TypeScript functions that execute in milliseconds and survive any framework upgrade.
3. **Composition-root discipline:** `.cursor/rules/module-boundaries.mdc` reinforces that `apps/api/src/app.ts` is strictly a composition root (plugins, deps, `/health`, route registration), never business or route logic.

---

## 4. File & Function Size Caps

Both repositories enforce hard complexity caps in `eslint.config.mjs` (skipping blank lines and comments) to prevent monolithic files from accumulating — especially important in AI-assisted codebases where agents otherwise bloat existing files instead of extracting modules:

| Scope | `max-lines` (file) | `max-lines-per-function` | Notes |
| --- | --- | --- | --- |
| Default (`apps/**/*.{ts,tsx}`, `libs/**/*.ts`) | **320** | **160** | Enforced everywhere unless explicitly exempted |
| `apps/web/**` (in `gestao-veiculos`) | 320 | **280** | `clinica-app` keeps the stricter **160** cap on web |
| `libs/db/src/{pg,memory}-store.ts` | **560** | 160 | Store facades naturally aggregate port methods; `clinica-app` delegates to `pg-*.ts` slices |
| Test files (`**/test/**`, `**/*.test.ts`) | 320 | **280** | Allows descriptive multi-step integration tests |
| Domain-specific exceptions (`gestao-veiculos` only) | 360–560 | 320–450 | Granted only for `VeiculoDetalhe.tsx`, `chat/{tools,actions}.ts`, `routes/chat.ts`, `libs/domain/src/ops.ts` |

**Boilerplate Guideline:** Start every new project with **320 / 160** defaults, **560** for store facades, and **280** for tests. Prefer extracting modules/slices (as `clinica-app` does in `libs/db/src/pg-*.ts`) rather than adding ESLint exceptions.

---

## 5. Architectural Decision Lineage (ADR Synthesis)

The stack did not emerge arbitrarily; it evolved through explicit ADRs with documented supersession chains. Understanding *why* earlier ideas were rejected prevents repeating dead ends in new projects.

### Evolution & Supersession Chains (`gestao-veiculos` ADRs 0001–0023)

```mermaid
flowchart LR
  A0003["ADR-0003: Direct Asaas"] -->|"superseded by"| A0012["ADR-0012: BillingPort + Asaas Adapter"]
  A0005["ADR-0005: Owner + Store"] -->|"superseded by"| A0009["ADR-0009: Platform -> Brand -> Store"]
  A0006["ADR-0006: Supabase Auth/DB"] -->|"superseded by"| A0010["ADR-0010: Own Postgres + API Auth"]
  A0007["ADR-0007: Next.js Full-Stack"] -->|"superseded by"| A0011["ADR-0011: Split apps/web + apps/api"]
  A0014["ADR-0014: Vercel + Fly.io Docker"] -->|"host updated by"| A0022["ADR-0022: Railway Default + Fly Alt"]
  A0015["ADR-0015: shadcn + Dark Ops"] -->|"theme updated by"| A0016["ADR-0016: Light Default + Dark Toggle"]
```

### Core Stack Decisions Inherited by Every New Project

- **ADR-0008 (Strangler Reference, Not Copy):** When replacing a legacy product (static MVP in `gestao-veiculos`, Lovable app in `clinica-app`), keep the legacy product read-only as a parity oracle; never port legacy anti-patterns (`innerHTML`, Supabase RLS, dead UI stubs) into the new app.
- **ADR-0010 (Own PostgreSQL as System of Record):** Reject BaaS lock-in (Supabase Auth/Storage/RLS) when building white-label or multi-tenant SaaS with custom domains. Own PostgreSQL + API-managed sessions + a `StoragePort` keep tenancy, billing, and auth under complete application control.
- **ADR-0011 (Separate `apps/web` + `apps/api`):** Keep secrets, webhooks, rate limits, and database pools in a dedicated Fastify API; keep Next.js focused on rendering and same-origin BFF proxying.
- **ADR-0012 (Ports & Adapters for External Vendors):** Wrap billing (`BillingPort`), storage (`StoragePort`), and mailers (`Mailer`) behind interfaces with fake/in-memory adapters for deterministic testing.
- **ADR-0013 (Nx Monorepo):** Share domain and Zod contracts safely via ESLint-enforced tags.
- **ADR-0014 & ADR-0022 (Vercel + Railway/Docker):** Deploy Next.js to Vercel (Root Directory `apps/web`) and Fastify as a hardened Docker image on Railway (with private-network Postgres and mounted persistent volume), keeping `fly.toml` as a portable fallback.
- **ADR-0015 & ADR-0016 (Tailwind v4 + shadcn/Radix + Light/Dark Theme):** Own accessible UI primitives in-repo; default to light theme with an optional dark toggle (`localStorage` + inline nonce-protected boot script to prevent flash of unstyled theme).
- **ADR-0019 & ADR-0020 (Closed-Toolset AI + Confirmed Proposals):** Never give an LLM raw SQL access when Postgres has no RLS; expose closed tools backed by `libs/domain`, inject tenant scope server-side, and gate all writes behind explicit user confirmation.
- **ADR-0023 (Protected `main` + PR-Only Squash Delivery):** No direct pushes to `main`. Every change lands via a branch, green CI + security workflows, CodeRabbit review resolution, and squash merge.

### Domain-Specific Extensions Proven in `clinica-app` (ADRs 0001–0004)

- **CA ADR-0001:** Formally inherits GV's stack without reopening foundational choices — proving this blueprint's portability across verticals.
- **CA ADR-0002 (Clinic Tenancy + RBAC):** Shows that the boilerplate must support configurable tenancy models: either hierarchical (`Platform -> Brand -> Store`, GV) or flat multi-role (`Tenant + Membership{role, active}`, CA).
- **CA ADR-0003 (Pure Domain Rule Hierarchy):** Complex multi-level business calculations (3-level commission lookup) belong in `libs/domain` with parity tests against legacy logic.
- **CA ADR-0004 (LGPD / Regulated Data):** Sensitive PII/health/photo data must pass exclusively through API access guards, never appear in logs or test names, and support formal request workflows (access, correction, export, anonymization).
