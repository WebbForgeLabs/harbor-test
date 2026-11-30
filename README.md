# SaaS Full-Stack & Agentic Engineering Boilerplate Blueprint

> Comprehensive technical and architectural reference synthesized from two production-track monorepos — **`gestao-veiculos`** (white-label vehicle dealership SaaS) and **`clinica-app`** (aesthetic clinic operations SaaS) — designed to serve as the authoritative specification for bootstrapping any new SaaS project.

---

> **Status:** Facts about `gestao-veiculos` and `clinica-app` were checked against their source files on the verification pass (paths, ESLint caps, CI job names, ADR counts, route prefixes). The Golden Boilerplate column and the configuration templates in `08` are a **target design**. No file in that target exists yet, and no template has been run.

## 1. Purpose of This Documentation

Both `gestao-veiculos` and `clinica-app` were built on the same architectural spine: an **Nx TypeScript monorepo** pairing a **Next.js 15** frontend with a **Fastify 5** API, a **zero-dependency pure TypeScript domain**, **Zod 4** shared contracts, **raw parameterized PostgreSQL 16** behind a **hexagonal dual-store port (`PgStore` + `MemoryStore`)**, and a disciplined **Agentic Engineering stack** powered by **TLC Spec-Driven Development** and the **TLC Harness Toolkit**.

However, the two repositories sit at different stages of operational maturity:

- **`gestao-veiculos`** is the **hardened production reference**: same-origin Next.js BFF proxy, per-request nonce CSP, `HttpOnly` SHA-256-hashed sessions, double-submit CSRF, `@fastify/rate-limit`, `prod-config.ts` fail-fast boot checks, shadcn/Radix UI kit, `libs/billing` (Asaas + Fake), hardened multi-stage API Docker image, SHA-pinned CI/Security/Deploy workflows, Playwright E2E, Web Vitest, and a complete **in-app AI Assistant** with closed tools, human-in-the-loop proposals, OWASP LLM controls, and offline + live evals.
- **`clinica-app`** is a leaner second-generation fork that introduced **cleaner architectural evolutions** worth promoting into the boilerplate: 3-role / 36-permission-key RBAC (`permissoesPadrao`), slice-decomposed `Store` interfaces (`pg-*.ts` / `memory-*.ts`), strictly relational PostgreSQL tables (avoiding JSONB blobs), timezone-safe `America/Sao_Paulo` date helpers, DB-backed login lockout, a Resend transactional mailer port, portable CI without macOS-only legacy tests, and an automated tmpfs real-Postgres integration runner (`scripts/test-pg.sh`).

This blueprint documents **every technology involved**, **why each was chosen**, **how the two repositories compare**, and **the exact Golden Boilerplate target** that combines the best of both while discarding legacy debt.

---

## 2. Documentation Suite Index

| Document | Scope | Primary Audience |
| --- | --- | --- |
| [`01-monorepo-and-architecture.md`](./01-monorepo-and-architecture.md) | Nx 20.8 workspace, TypeScript 5.8, ESLint 10 module boundaries & file/function size caps, ADR rationale synthesis (GV 0001–0023 + CA 0001–0004) | Architects, Tech Leads |
| [`02-frontend-architecture.md`](./02-frontend-architecture.md) | Next.js 15 App Router, React 19, same-origin BFF proxy (`/api/[...path]`), nonce CSP & security headers, Tailwind CSS 4, shadcn/Radix UI kit, theming, web testing | Frontend Engineers |
| [`03-backend-domain-data-security.md`](./03-backend-domain-data-security.md) | Fastify 5 composition root, pure `libs/domain`, Zod 4 `libs/api-contracts`, dual-store `libs/db`, raw `pg` rationale, storage/billing/mailer ports, unified auth, CSRF, RBAC, tenancy & security | Backend & Security Engineers |
| [`04-testing-qa-and-ci-devops.md`](./04-testing-qa-and-ci-devops.md) | Vitest 3 test pyramid, tmpfs real-Postgres testing, Playwright E2E, traceability (`proofs.md`, `verification.md`), SHA-pinned GitHub Actions (`ci.yml`, `security.yml`, `deploy.yml`), hardened Dockerfile, Vercel/Railway/Fly, CodeRabbit | QA, DevOps, Platform Engineers |
| [`05-ai-runtime-infrastructure.md`](./05-ai-runtime-infrastructure.md) | In-app AI Assistant: OpenRouter raw `fetch` SSE, closed toolset over `libs/domain`, server-side tenancy injection, proposal confirm state machine, notes/voice, OWASP LLM Top 10 defenses, offline cassette + live evals | AI & Backend Engineers |
| [`06-agentic-engineering-skills-and-tlc.md`](./06-agentic-engineering-skills-and-tlc.md) | Repo memory (`AGENTS.md`, `.cursor/rules/*`, `.specs/`), full 17-skill catalog, `tlc-prd` v1.0.0, `tlc-spec-driven` v4.1.0, EARS notation, visual binding, all 8 stdlib Python deterministic gate scripts | Engineering Leads, AI-Assisted Devs |
| [`07-harnessing-architecture.md`](./07-harnessing-architecture.md) | `@tech-leads-club/harness-toolkit`: two-tier config (global + repo), Cursor & Claude Code hook shims (`tlc-exec.mjs`), non-configurable safety floor, Grind, PlanGate, ShipGate, declarative rules, comment gate, model enforcement, stagnation & lessons auto-sync | Platform & AI Tooling Operators |
| [`08-boilerplate-bootstrap-blueprint.md`](./08-boilerplate-bootstrap-blueprint.md) | Target Golden Boilerplate directory tree, Adopt / Exclude / Fix matrix, canonical config templates, and step-by-step New Project Bootstrap Playbook | Anyone starting a new project |

---

## 3. Master System Architecture Diagrams

### 3.1 Full-Stack Runtime & Trust Boundary Topology

```mermaid
flowchart LR
  Browser["Browser (Next.js CSR + SSR)"] -->|"HTTPS Same-Origin + HttpOnly Cookie + x-csrf-token"| NextWeb["Next.js 15 App Router (apps/web)"]
  NextWeb -->|"middleware.ts (Per-Request Nonce CSP) + next.config.js Headers"| Browser
  NextWeb -->|"app/api/[...path]/route.ts (Origin Check + Root Allowlist)"| FastifyAPI["Fastify 5 API (apps/api)"]

  subgraph apiBoundary ["API Trust Boundary (Railway / Docker)"]
    FastifyAPI --> Guards["Auth + Tenancy + RBAC + RateLimit + CSRF"]
    Guards --> Contracts["libs/api-contracts (Zod 4)"]
    Guards --> Domain["libs/domain (Pure TS - Zero Deps)"]
    Guards --> StorePort["libs/db (Store Port)"]
    Guards --> StoragePort["libs/storage (StoragePort)"]
    Guards --> BillingPort["libs/billing (BillingPort - Optional)"]
    Guards --> MailerPort["Mailer Port (Resend - Optional)"]
    Guards --> AiModule["apps/api/src/chat (Closed Tools - Optional)"]
  end

  StorePort -->|"Production (Parameterized SQL)"| Postgres["PostgreSQL 16"]
  StorePort -->|"Fast Tests (app.inject)"| Memory["MemoryStore"]
  StoragePort -->|"Atomic LocalFS (Symlink-Safe)"| DiskVol["Persistent Volume"]
  BillingPort -->|"HTTPS + Webhook HMAC/Token"| Asaas["Asaas (or Fake Adapter)"]
  MailerPort -->|"HTTPS"| Resend["Resend API"]
  AiModule -->|"Raw fetch SSE (Server Key Only)"| OpenRouter["OpenRouter LLM"]
```

### 3.2 End-to-End Engineering & Delivery Lifecycle

```mermaid
flowchart TD
  Idea["Product Idea"] --> Prd["tlc-prd (.prd/slug.md)"]
  Prd --> Specify["tlc-spec-driven: Specify (EARS + validate_spec.py)"]
  Specify --> Design["tlc-spec-driven: Design (design.md)"]
  Design --> Tasks["tlc-spec-driven: Tasks (validate_tasks.py --execute)"]
  Tasks --> Code["Execute: Atomic Commits (check_commit.py)"]
  Code --> Proofs["check_proofs.py (proofs.md)"]
  Proofs --> Verify["Parallel Verifier + Screens Agent (validate_verification.py)"]
  Verify --> PrOpen["Pull Request to Protected main"]

  subgraph harnessRuntime ["TLC Harness Runtime (Cursor + Claude Code)"]
    PreTool["preToolUse: Safety Floor + Model Allowlist + Stall Detection"]
    StopLoop["stop: Grind Loop + PlanGate + Operator Rules + Comment Gate"]
    LessonSync["Auto-Sync: state/lessons.json -> harness-lessons.mdc"]
  end

  Code -.->|"Enforced per tool & turn"| harnessRuntime

  PrOpen --> CiGate["GitHub Actions: ci.yml + security.yml + CodeRabbit"]
  CiGate --> Squash["Squash Merge to main"]
  Squash --> DeployGate["Manual Gated deploy.yml (SHA + Confirm DEPLOY)"]
  DeployGate --> Prod["Vercel (apps/web) + Railway Docker (apps/api)"]
```

---

## 4. Complete Technology Catalog (Golden Boilerplate Target)

| Layer | Technology & Version | Why We Use It |
| --- | --- | --- |
| **Monorepo** | **Nx `20.8.0`**, **TypeScript `5.8.0`**, **ESLint `10.15.0`** (`@nx/eslint-plugin`) | Per-project tags (`type:*`, `scope:*`) enforce strict architectural boundaries at lint time; web can never import DB/API code, and domain can never import external I/O. |
| **Frontend Runtime** | **Next.js `15.5.29`** (App Router), **React `19.3.1`** | Combines thin server-side routes/SSR public pages, a built-in same-origin BFF proxy (`app/api/[...path]`), and middleware for per-request nonce CSP. |
| **Styling & UI Kit** | **Tailwind CSS `4.3.5`** (`@tailwindcss/postcss`), **Radix UI**, **shadcn/ui** pattern, **CVA**, `clsx`, `tailwind-merge`, **Lucide**, **Sonner** | Accessible headless primitives owned directly in `apps/web/components/ui/` without heavy runtime lock-in (rejected MUI/Mantine in ADR-0015). |
| **Optional Rich UI** | **TanStack Table `8.21`**, **TipTap `3.35`** + `sanitize-html`, **dnd-kit**, **Embla**, **cmdk** | Installed only when a feature needs sortable data tables, sanitized rich text, drag-and-drop sorting, carousels, or comboboxes. |
| **Backend API** | **Fastify `5.12.8`**, **`tsx 4.19.0`**, `@fastify/cors`, `@fastify/rate-limit`, `bcryptjs` | Decouples secrets, webhooks, long-running connections, and scaling from Vercel serverless functions (ADR-0011). `app.inject()` enables sub-second in-process API tests. |
| **Contracts** | **Zod `4.6.7`** (`libs/api-contracts`) | Single source of truth for request validation and response DTOs shared between `apps/web` and `apps/api`, with zero coupling to infra libs. |
| **Domain** | Pure **TypeScript** (`libs/domain`) | Zero external dependencies. Financial formulas, permissions, state machines, and timezone-safe date rules stay 100% deterministic and unit-testable. |
| **Database** | **PostgreSQL 16** via raw **`pg 8.23.1`** + numbered SQL migrations (`libs/db`) | Explicit parameterized SQL (`$1, $2`), `FOR UPDATE` locks, `ON CONFLICT` tenant guards, and advisory-locked migrations without ORM magic or BaaS lock-in (ADR-0010). |
| **Testing** | **Vitest `3.2.0`** (domain, API, web), **Playwright `1.65.1`** (E2E), **Docker tmpfs Postgres** | Fast deterministic feedback via `MemoryStore` + `app.inject()`, backed by real PostgreSQL transaction/trigger tests on disposable tmpfs containers (`scripts/test-pg.sh`). |
| **Security & CI** | **GitHub Actions** (SHA-pinned), **gitleaks**, **Semgrep**, **CodeQL**, **Trivy**, **`npm audit`**, **CodeRabbit** | Defense-in-depth across static checks, secret scanning, OWASP SAST, container vulnerability scanning, and automated AI PR review against repo invariants. |
| **Hosting** | **Vercel** (`apps/web`), **Railway** (or **Fly.io**) Docker (`apps/api` + Postgres + volume) | Matches each workload: edge/CDN SSR for Next.js, persistent container + private Postgres + mounted disk volume for Fastify (ADR-0014, ADR-0022). |
| **In-App AI (Opt.)** | **OpenRouter** (raw `fetch` SSE, default `openai/gpt-4o-mini`) + closed domain tools | No vendor SDK bloat, no text-to-SQL risk. Tenancy injected server-side; writes require human-in-the-loop proposal confirmation; tested via offline cassettes + live evals. |
| **Agentic Process** | **TLC Spec-Driven `v4.1.0`**, **TLC PRD `v1.0.0`**, **17 Cursor Skills**, **`.specs/`** memory | Enforces spec-before-code with EARS criteria, deterministic Python gate scripts, visual binding, and independent verification before PRs. |
| **Harnessing** | **`@tech-leads-club/harness-toolkit`** (`tlc-exec.mjs` shims for Cursor & Claude Code) | Runtime safety floor, Grind test-retry loops, PlanGate, declarative operator rules, subagent model enforcement, stall/stagnation detection, and self-learning lessons sync. |

---

## 5. Cross-Project Comparison: `gestao-veiculos` vs `clinica-app` vs Golden Boilerplate

| Dimension | `gestao-veiculos` | `clinica-app` | Golden Boilerplate Target |
| --- | --- | --- | --- |
| **Monorepo & Lint** | Nx 20.8, ESLint 10 boundaries, 320/160 caps + chat exceptions | Identical core, stricter 160 web fn cap, no chat exceptions | Unified Nx 20.8 + ESLint 10 boundary matrix & size caps |
| **Frontend Transport** | Same-origin Next.js BFF `/api/[...path]` | Direct browser calls to Fastify + CORS | **Adopt GV**: Same-origin BFF proxy |
| **Session & CSRF** | `HttpOnly` cookie (SHA-256 `token_hash`) + double-submit CSRF | Plaintext UUID in `localStorage` + `x-session-id` | **Adopt GV**: `HttpOnly` hashed cookie + double-submit CSRF |
| **CSP & Headers** | Per-request nonce CSP (`middleware.ts`) + full security headers | None | **Adopt GV**: Nonce CSP + full security headers |
| **UI System** | Tailwind 4 + shadcn/Radix + CVA + dark/light + white-label | Handwritten CSS, unused Radix/CVA/Sonner deps | **Adopt GV**: Tailwind 4 + minimal shadcn/Radix base (prune unused deps) |
| **Tenancy & RBAC** | `Marca -> Loja`, 1 role (`dono`), 403 on foreign tenant | `Clinica`, 3 roles / 36 permission keys, 404 on foreign id (except `clinica.ts`) | **Combine**: Consistent 404 (or explicit 403) + **CA's** `permissoesPadrao` RBAC |
| **Date Handling** | UTC `hoje` default (known post-21h BRT trap) | Explicit `America/Sao_Paulo` helpers | **Adopt CA**: Explicit business-timezone date helper in `libs/domain` |
| **DB Schema & Store** | Monolithic `Store` interface + JSONB payloads + `pg_advisory_lock` | Slice-decomposed `Store` + relational tables (no advisory lock) | **Combine**: **CA** slice interfaces & relational tables + **GV** advisory lock & pool config |
| **Storage Port** | Atomic writes, `lstat`/`realpath` symlink guard, magic bytes | Non-atomic writes, `put`/`remove` miss symlink check | **Adopt GV**: Hardened atomic symlink-safe `LocalFsStorage` |
| **Rate Limit & Auth** | `@fastify/rate-limit` (IP + account + per-route) + timing equalization | DB-backed 5-fail/15m login lockout, Resend mailer, invites | **Combine**: **GV** rate-limit & timing safety + **CA** DB lockout & Resend mailer |
| **Testing** | Domain (91), API (233), Web (131), E2E (13), 1 PG smoke, Legacy JSC | Domain (62), API (225), 0 Web, 0 E2E, 27 real-PG tests (`test-pg.sh`) | **Combine**: **GV** full pyramid (minus Legacy JSC) + **CA** `scripts/test-pg.sh` in CI |
| **CI & Security** | `ci.yml`, `security.yml` (gitleaks/Semgrep/CodeQL/Trivy), manual `deploy.yml` | Single `ci.yml` job (`test-all.sh`), tag-pinned actions | **Adopt GV**: SHA-pinned CI + Security + Gated Deploy + PG job |
| **Container Image** | Multi-stage SHA-pinned Alpine, `tini`, `su-exec`, non-root, `/health` DB ping | Single-stage, devDeps included, root user, no DB ping | **Adopt GV**: Hardened multi-stage Dockerfile + DB-ping `/health` |
| **In-App AI** | Complete OpenRouter closed-tools assistant + proposals + evals | Planned slot (`F-12`), none implemented | **Adopt GV** as optional plug-in module (with LGPD/PII guardrails) |
| **TLC & Harness** | 16 skills, `tlc-spec-driven` v4.1, grind stuck on legacy `test.sh` | 14 skills, `tlc-spec-driven` v4.1, portable `test-all.sh` grind | **Combine**: All 17 skills + portable `test-all.sh` grind + global & repo harness |
