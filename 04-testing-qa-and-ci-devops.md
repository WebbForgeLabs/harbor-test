# 04 — Testing Pyramid, Quality Traceability, CI/CD & DevOps

> This document covers the multi-layer testing architecture, spec-to-test traceability, SHA-pinned GitHub Actions CI/Security/Deploy pipelines, hardened containerization, cloud hosting, and automated PR review governance across both repositories.

---

## 1. The Five-Layer Test Pyramid (Golden Boilerplate)

Both repositories use **Vitest `3.2.0`** as the core runner, with `gestao-veiculos` adding **Web unit/security tests** and **Playwright `1.65.1` E2E**, and `clinica-app` adding a comprehensive **automated tmpfs real-PostgreSQL integration suite (`scripts/test-pg.sh`)**.

```mermaid
flowchart TB
  E2E["Layer 5: Playwright E2E (Chromium, real HTTP, HttpOnly cookie assertions)"]
  PgReal["Layer 4: Real PostgreSQL Integration (tmpfs Postgres 16 + scripts/test-pg.sh + rollback triggers)"]
  WebUnit["Layer 3: Web Unit & Security Tests (Vitest node env: CSP, BFF proxy, XSS, pure models)"]
  ApiInt["Layer 2: Fastify API Integration (Vitest + app.inject + MemoryStore: auth, tenancy, RBAC, 400/401/403/404)"]
  DomainUnit["Layer 1: Pure Domain Unit Tests (Vitest node env, zero I/O, financial/state/date contracts)"]

  E2E --> PgReal
  PgReal --> WebUnit
  WebUnit --> ApiInt
  ApiInt --> DomainUnit
```

### Observed Coverage Across Both Projects

| Layer | `gestao-veiculos` | `clinica-app` | Boilerplate Standard |
| --- | --- | --- | --- |
| **Domain Unit** (`libs/domain/test/`) | 91 tests / 12 files | 62 tests / 14 files | **Required** (`npm run test:domain`) |
| **API Integration** (`apps/api/test/`) | 233 tests / 40 files | 225 tests / 60 files | **Required** (`npm run test:api`, `app.inject` + `MemoryStore`) |
| **Web Unit & Security** (`apps/web/`) | 131 tests / 16 files | 0 (no runner) | **Required** (`npm run test:web` — node env, no jsdom) |
| **Real PostgreSQL** (`*-pg-real.test.ts`) | 1 smoke test (in CI) | 27 tests / 6 files (`test-pg.sh`, local only) | **Required in CI & locally** (`scripts/test-pg.sh` + CI Postgres service) |
| **E2E** (`e2e/*.spec.ts`) | 13 tests / 4 specs | 0 | **Required** (`npm run test:e2e`, Chromium, fresh user per test) |
| **Legacy MVP** (`scripts/test.sh`) | 139 assertions (macOS JSC) | None | **Exclude** (legacy parity oracle only; breaks Linux CI) |

### Key Testing Patterns to Preserve

1. **Zero Shared State in API Tests:** Every test builds a fresh `buildApp({ store: new MemoryStore() })`, calls `app.inject(...)`, and signs up its own tenant/users. Naming follows feature prefixes (`cmd-`, `cx-`, `srv-`, `security-`, `chat-`).
2. **`TEST_DATABASE_URL` Isolation (Never Read `DATABASE_URL`):** Real Postgres tests (`describe.skipIf(!process.env.TEST_DATABASE_URL)`) **never** fall back to `DATABASE_URL`, guaranteeing `npm test` can never mutate a dev or production database.
3. **Disposable `tmpfs` Postgres Runner (`scripts/test-pg.sh` from `clinica-app`):** Spins up `docker-compose.test.yml` (Postgres 16 on `tmpfs`, dedicated test port), runs `scripts/migrate.ts`, executes all `*-pg-real.test.ts` suites (including SQL trigger-forced transaction rollback tests like `cx-pg-real.test.ts`), and tears down with `docker compose down -v` in a `trap`.
4. **Portable Root Gate (`scripts/test-all.sh`):** `clinica-app` runs `lint` -> `typecheck` -> `test:domain` -> `test:api` on both macOS and Linux (it has no web test step, because it has no web test runner). `gestao-veiculos`'s `scripts/test-all.sh` runs the macOS-only `jsc` suite via `scripts/test.sh` first. The Golden Boilerplate adds `test:web` once web tests exist.
5. **E2E Security Assertions (`e2e/auth-security.spec.ts`):** Playwright verifies that the session cookie is `HttpOnly`, the CSRF cookie is readable, and zero auth tokens exist in `localStorage`.
6. **Operational Verification Scripts (from `gestao-veiculos`):**
   - `scripts/seed-demo.ts`: HTTP-only public API seeder. In `clinica-app` it refuses `NODE_ENV=production` and refuses to run when `admin@demo.test` already exists. In `gestao-veiculos` it has no production guard, so it is a hazard for real databases.
   - `scripts/smoke-deploy.mjs`: Live staging smoke suite with cookie jar (`PASS`/`FAIL` per endpoint).
   - `scripts/smoke-webhook.mjs`: Verifies signed vs forged billing webhooks.
   - `scripts/bench-carga.ts`: Concurrent load benchmark (`BENCH_CONCURRENCY`).

---

## 2. Spec-to-Test Traceability & Review Guidelines

- **Feature-Level Proof Chain (`.specs/features/<slug>/`):**
  - `spec.md` defines numbered EARS criteria (`CAT-01`, `CAT-02`).
  - `tasks.md` defines `## Checks` (`C1..Cn`), each mapped to a `Proof: run <name> | <exact test line>`.
  - `check_proofs.py` executes all proofs at `HEAD` and writes `proofs.md`.
  - An independent Verifier writes `verification.md` with per-check `Holds` verdicts and closed findings.
- **Global Test Matrix (`docs/spec/test-matrix.md`):** Maps acceptance IDs to test files (keep updated per slice; `gestao-veiculos`'s matrix drifted after slice 3).
- **Review Priority Hierarchy (`docs/review-guidelines.md` from `gestao-veiculos`):**
  1. Cross-tenant data access
  2. Money, ledger, and financial calculations
  3. Database migrations & store parity (`PgStore` + `MemoryStore`)
  4. Secrets, auth, CSRF, and production boot safety
  5. Business rules missing domain tests
  6. Code style & size caps

---

## 3. CI/CD & Security Pipeline Architecture (Adopt from `gestao-veiculos`)

`clinica-app` currently runs only a single tag-pinned `ci.yml` job with no security scanning, no Postgres CI job, and no deploy gate. The Golden Boilerplate adopts `gestao-veiculos`'s **three-workflow SHA-pinned architecture** and adds `clinica-app`'s full `*-pg-real` suite into the Postgres CI job.

```mermaid
flowchart LR
  PR["PR / Push to main"] --> CI["ci.yml (SHA-Pinned Actions)"]
  PR --> SEC["security.yml (SHA-Pinned Actions)"]
  PR --> CR["CodeRabbit (.coderabbit.yaml)"]

  subgraph ciJobs [ci.yml]
    Check["check: npm ci -> audit -> lint -> typecheck -> domain/api/web tests -> next build -> docker build"]
    PgJob["postgres-security: Postgres 16 service -> migrate.ts -> pgstore.smoke (gestao-veiculos)"]
  end

  subgraph secJobs [security.yml]
    Static["static: npm audit --audit-level=high + static-checks.sh"]
    Secrets["secrets: gitleaks (full git history, SHA-256 binary)"]
    Sast["sast: Semgrep p/owasp-top-ten + CodeQL (public repos)"]
    Img["image: Trivy HIGH/CRITICAL (ignore-unfixed)"]
  end

  CI --> ciJobs
  SEC --> secJobs
  ciJobs --> Merge["Squash Merge to Protected main"]
  secJobs --> Merge
  CR --> Merge

  Merge --> ManualDeploy["Manual workflow_dispatch: deploy.yml (sha + target + confirm=DEPLOY)"]
  ManualDeploy --> Gate["Gate Job: Verify 40-char SHA on origin/main + All Checks Green"]
  Gate --> VercelProd["Vercel CLI (--prebuilt --prod)"]
  Gate --> RailwayProd["Railway CLI (API Container)"]
```

### Why Every Security Scanner Exists

| Scanner | What It Catches |
| --- | --- |
| **`npm audit --audit-level=high`** | Vulnerable runtime npm dependencies (`--omit=dev` in `ci.yml`). |
| **`static-checks.sh`** (from `security-release-verification`) | Unpinned GitHub Actions, SQL/XSS sinks, dev secrets in prod defaults, secret logging. |
| **Gitleaks** (v8.24.3, SHA-256 pinned) | Hardcoded credentials or API keys anywhere in full Git history. |
| **Semgrep** (`p/owasp-top-ten`) | OWASP Top 10 static vulnerabilities (injection, unsafe redirects, header issues). |
| **CodeQL** | Deep semantic taint analysis (runs on public repositories). |
| **Trivy** (v0.69.3, HIGH/CRITICAL) | OS & Node package CVEs inside the built API Docker image. |
| **Staging Cross-Tenant Sweep** (manual `workflow_dispatch`) | Live cross-tenant authorization probe against staging environments. |

### Why Manual Gated Deployment (`deploy.yml`)

- Nothing auto-deploys blindly on push in `gestao-veiculos`: `deploy.yml` requires `workflow_dispatch` with an exact 40-character `sha` on `origin/main`, a target (`web`, `api`, `both`), and the literal confirmation string `DEPLOY`.
- The `gate` job queries GitHub Check Runs for that exact SHA and aborts if any check is not `success`, `neutral`, or `skipped`, before deploying via pinned `vercel` and `@railway/cli` versions under the `production` GitHub Environment.

---

## 4. Containerization & Cloud Hosting

### Hardened API Dockerfile (Adopt `gestao-veiculos/apps/api/Dockerfile`)

Do **not** copy `clinica-app/Dockerfile.api` (single-stage, installs devDependencies, runs as `root`, no healthcheck, no `tini`). Always use the hardened multi-stage template:

1. **Base Image:** `node:22-alpine` **pinned by SHA-256 digest**.
2. **Stage 1 (`deps`):** `npm ci --omit=dev` (zero devDependencies in production).
3. **Stage 2 (`runner`):**
   - Installs `tini` (PID 1 signal forwarding) and `su-exec` (privilege drop).
   - **Removes `npm` and `npx`** from the final image to eliminate Trivy HIGH findings in bundled npm sub-dependencies.
   - Sets `NODE_ENV=production`, `HEALTHCHECK` calling `GET /health` (which pings PostgreSQL), and entrypoint `tini -- apps/api/docker-entrypoint.sh`.
   - `docker-entrypoint.sh` fixes ownership of the mounted upload volume (`chown` `UPLOADS_DIR`, required on hosts like Railway that mount volumes as `root:root`), optionally runs `scripts/migrate.ts` when `RUN_MIGRATIONS=1` (single-replica mode), and drops privileges to `USER node` via `su-exec` before exec'ing `tsx --tsconfig tsconfig.base.json apps/api/src/main.ts`.

### Cloud Topology (ADR-0014 & ADR-0022)

- **Web (`apps/web`):** **Vercel** with Root Directory `apps/web`, `apps/web/vercel.json` running `cd ../.. && npm ci` and `cd ../.. && npx next build apps/web`, and `API_URL` pointing to the Fastify API.
- **API (`apps/api`) + Data Plane:** **Railway** (default) with managed PostgreSQL 16 over private networking, a persistent disk volume mounted at `UPLOADS_DIR`, `CLIENT_IP_HEADER=x-real-ip`, and pre-deploy migrations. **Fly.io** (`fly.toml` with `release_command` and `TRUST_PROXY=uniquelocal`) is maintained as a portable alternative.
- **Local Development (`docker-compose.yml`):** Postgres 16-alpine with healthcheck + optional containerized API service, using distinct host ports per project (e.g., `5433` GV, `5434` CA, test tmpfs on `5435`/`5436`).

---

## 5. Automated PR Governance (`.coderabbit.yaml` & Branch Protection)

Both repositories enforce ADR-0023 (`main` protected, squash merge only, no direct push) paired with **CodeRabbit** (`profile: assertive`, `poem: false`, `commit_status: true`, `drafts: false`):

- **Path-Scoped Review Instructions:**
  - `libs/domain`: Verify zero external imports, pure functions, timezone-safe dates, and matching unit tests.
  - `apps/api`: Verify tenant guard + RBAC permission check, `HttpOnly` cookie/CSRF invariants, `prod-config.ts` fail-fast, `app.ts` composition-only discipline, `Store` pair updates, Zod validation, and zero PII/secret logging.
  - `libs/db`: Block edits to applied migrations; block SQL string concatenation.
  - `apps/web`: Verify UI language consistency and no domain rules duplicated in browser code.
  - `**/*.{test,spec}.ts`: Flag any deleted, skipped, or weakened assertions.
  - `.github/workflows/**`: Verify GitHub Actions are pinned by commit SHA.
  - `docs/adr/**`: Enforce ADR immutability (supersede rather than rewrite).
- **Knowledge Base Grounding:** Point `.coderabbit.yaml` `knowledge_base` at `AGENTS.md`, `docs/review-guidelines.md`, `.cursor/rules/**/*.mdc`, and `docs/adr/**/*.md`, with `eslint` and `gitleaks` tools enabled.
