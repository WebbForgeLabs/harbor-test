# 03 — Back-End, Pure Domain, Data & Security Architecture

> This document details the Fastify 5 API, zero-dependency `libs/domain`, Zod 4 `libs/api-contracts`, hexagonal dual-store `libs/db`, storage/billing/mailer ports, and the unified authentication, tenancy, RBAC, and security model synthesized from both repositories.

---

## 1. Fastify 5 API Architecture (`apps/api`)

### 1.1 Composition Root Discipline (`main.ts` vs `app.ts` vs `routes/*.ts`)

Both repositories enforce a strict separation between **process bootstrap**, **application composition**, and **HTTP route handlers**:

- **`apps/api/src/main.ts` (Process Entrypoint):**
  1. Runs fail-fast production config validation (`productionConfigProblems(process.env)` in GV; `bootConfig(process.env)` in CA) and exits immediately with code `1` if production invariants are missing.
  2. Instantiates concrete infrastructure adapters: `PgStore(DATABASE_URL, poolOpts)` (or `MemoryStore` only when `DATABASE_URL` is unset, which is dev and tests only), `LocalFsStorage(FOTOS_DIR or UPLOADS_DIR)`, optional `AsaasBillingAdapter` / `FakeBillingAdapter`, optional `ResendMailer`.
  3. Calls `buildApp(deps)` and registers graceful `SIGINT` / `SIGTERM` shutdown (`shuttingDown` guard -> `app.close()` -> `store.close()`).
- **`apps/api/src/app.ts` (Pure Composition Root):**
  - Accepts `AppDeps = { store, storage, billing?, mailer?, now, chat?, ... }` with an **injectable clock (`now`)** so trial expiration, lockouts, and timezone tests are 100% deterministic.
  - Installs: custom raw-body JSON parser (required for webhook HMAC verification; maps invalid JSON to `400 invalid_body`), centralized error + 404 handlers, `@fastify/cors`, CSRF `onRequest` hook, `@fastify/rate-limit` (`global: false`), `x-content-type-options: nosniff` `onSend` hook, `/health` + `/health/ready` endpoints (running `store.ping()` and returning `503` on DB failure), and route module registrations.
  - **Rule:** Never place business logic or inline route handlers in `app.ts`.
- **`apps/api/src/routes/*.ts`:** One file per bounded domain area (with large areas split into sub-modules, as in `clinica-app/apps/api/src/routes/agenda-*.ts`).

### 1.2 Runtime & TypeScript Execution (`tsx`)

Both repos run the API directly via **`tsx 4.19.0`** (`tsx --tsconfig tsconfig.base.json apps/api/src/main.ts`) in both development (`tsx watch`) and production containers — eliminating a separate `tsc` build/emit pipeline while keeping strict static checking via `npm run typecheck` (`tsc --noEmit`).

---

## 2. Hexagonal Architecture & Shared Libraries (`libs/*`)

```mermaid
flowchart LR
  Routes["apps/api/src/routes/*"] --> Contracts["libs/api-contracts (Zod 4)"]
  Routes --> Domain["libs/domain (Pure TS)"]
  Routes --> StorePort["Store Interface (libs/db/src/store.ts)"]
  Routes --> StoragePort["StoragePort (libs/storage)"]
  Routes --> BillingPort["BillingPort (libs/billing)"]
  Routes --> MailerPort["Mailer Interface (apps/api/src/lib/mailer.ts)"]

  StorePort -.-> PgStore["PgStore (pg + Parameterized SQL)"]
  StorePort -.-> MemStore["MemoryStore (Fast Unit/API Tests)"]
  StoragePort -.-> LocalFs["LocalFsStorage (Atomic + Symlink-Safe)"]
  BillingPort -.-> Asaas["AsaasBillingAdapter"]
  BillingPort -.-> FakeBill["FakeBillingAdapter"]
  MailerPort -.-> Resend["ResendMailer"]
```

### 2.1 `libs/domain` — Zero-Dependency Pure Business Rules

- **Invariant:** Imports **no** other libraries and **no** external npm packages (`vitest` allowed in tests only). Enforced by ESLint `type:domain`.
- **What lives here:** Financial calculations (cost, profit, margins, commissions, comanda totals), state machines (LGPD transitions, proposal statuses), permission matrices (`permissoesPadrao`), validation helpers (CPF/CNPJ, image magic-byte detection), trial/lockout rules, and timezone-aware date helpers.
- **Critical Timezone Lesson (Adopt from `clinica-app`):**
  - `gestao-veiculos/libs/domain/src/caixa.ts` defaults `hoje` to `new Date().toISOString().slice(0, 10)` (UTC), which rolls over to tomorrow after 21:00 Brasília time — a documented known trap in `AGENTS.md`.
  - `clinica-app/libs/domain/src/caixa.ts` fixes this cleanly with explicit `America/Sao_Paulo` helpers (`dataCaixaSaoPaulo`, `limitesDiaSaoPaulo`).
  - **Boilerplate Rule:** Include a single canonical timezone-explicit date helper (e.g., `todayInTimeZone(date, tz)`) in `libs/domain` from day one; never default business dates to UTC slices.

### 2.2 `libs/api-contracts` — Shared Zod 4 Schemas

- **Invariant:** Imports only `zod` (`^4.6.7`) and `scope:shared` (`libs/domain` types). Enforced by ESLint `type:contract`.
- **Best Practices (from `gestao-veiculos`):**
  - Use Zod 4 top-level primitives (`z.email()`, `z.uuid()`, `z.flattenError`) instead of deprecated Zod 3 chains (`z.string().email()`).
  - Use plain `z.object(...)` to strip unknown keys (preventing mass assignment of server-owned fields like `tenantId` or `fotos`), and `z.strictObject(...)` on security-sensitive payloads like chat inputs.
  - Return uniform snake_case error envelopes (`400 { error: 'invalid_body' }`) and never echo raw internal `err.message` strings (re-map all 4xx/5xx in `lib/errors.ts`, fixing `clinica-app`'s 4xx pass-through gap).

### 2.3 `libs/db` — Dual-Store Port & Raw Parameterized PostgreSQL

- **Why Dual-Store (`Store` interface -> `PgStore` + `MemoryStore`)?**
  - API tests (`apps/api/test/*`) inject `new MemoryStore()` and execute hundreds of full HTTP route tests via `app.inject()` in ~1 second without Docker or DB setup.
  - Production and real-DB integration tests (`scripts/test-pg.sh`) inject `PgStore` against PostgreSQL 16.
  - **Rule:** Every new `Store` method updates `store.ts`, `MemoryStore`, and `PgStore` together.
- **Why Slice-Decomposed `Store` + Relational Tables (Adopt from `clinica-app`)?**
  - `gestao-veiculos` uses a monolithic `Store` interface and stores vehicle/entry payloads as JSONB blobs.
  - `clinica-app` composes slice interfaces (`GaleriaStore`, `LgpdStore`, `ProdutosStore`, etc.) delegating to `pg-*.ts` / `memory-*.ts` modules over strictly typed relational columns, foreign keys, and SQL `CHECK` constraints. This scales far better under the 560-line store cap.
- **Why Raw `pg` Parameterized SQL Instead of an ORM?**
  - Full control over explicit `BEGIN / COMMIT / ROLLBACK` transactions, `SELECT ... FOR UPDATE` row locks (invite redemption, password resets, comanda closing, stock deduction, atomic photo quota checks), composite tenant primary keys (`(tenant_id, id)`), and `ON CONFLICT ... WHERE tenant_id = EXCLUDED.tenant_id` guards.
  - Every query uses positional `$1, $2` bindings — zero SQL string interpolation (verified by `security.yml` static checks and CodeRabbit).
- **Pool & Migration Hardening (Adopt from `gestao-veiculos`):**
  - Configurable pool (`pg-pool-config.ts`): `max: 10`, `connectionTimeoutMillis: 5000`, `statement_timeout: 30000`, `idle_in_transaction_session_timeout: 30000`, `application_name`, with env overrides (`PG_POOL_MAX`, `PG_CONNECTION_TIMEOUT_MS`, `PG_STATEMENT_TIMEOUT_MS`).
  - Numbered immutable SQL migrations (`libs/db/src/migrations/001_*.sql`, never edit applied files) executed by `scripts/migrate.ts` inside `pg_advisory_lock(<constant>)` so concurrent deploys/replicas never race (fixing `clinica-app`'s unlocked migrator).

### 2.4 `libs/storage` — Hardened Local Filesystem Port (Adopt from `gestao-veiculos`)

- Interface: `put(key, bytes, contentType)`, `get(key)`, `remove(key)`.
- **Hardening required in the boilerplate (from GV `local-fs.ts`):**
  1. Server-generated keys scoped by tenant (`<tenantId>/<entityId>/<uuid>.<ext>`); extension derived from magic bytes, never user input.
  2. `safeKey` rejects NUL bytes, `.` and `..` segments, and backslashes.
  3. `assertInsideRoot` walks path segments with `lstat`, rejects symlinks, and checks `realpath` stays inside root on **all** operations (`put`, `get`, `remove` — fixing `clinica-app`'s missing symlink check on `put`/`remove`).
  4. Atomic writes (temp file + `rename`) with `.meta` sidecar.
  5. Upload validation: magic-byte detection (JPEG/PNG/WebP only — **SVG banned** to prevent stored XSS), size cap, declared MIME == detected MIME, and `cache-control: private, no-store` + `nosniff` on download.

### 2.5 Optional Ports: `libs/billing` (GV) & `Mailer` (CA)

- **`libs/billing` (`BillingPort`):** `createCustomer`, `createSubscription`, `verifyAndParseWebhook`. Includes `AsaasBillingAdapter` (15s timeout, HTTPS-only base URL, SHA-256 + `timingSafeEqual` webhook token check) and `FakeBillingAdapter` (HMAC-SHA256 for dev/tests). Webhook route persists `billing_webhook_events` with `ON CONFLICT DO NOTHING` for idempotency and stale-event ordering.
- **`Mailer` (`apps/api/src/lib/mailer.ts`):** `ResendMailer` from `clinica-app`, failing fast at boot if `RESEND_API_KEY` is set without `EMAIL_FROM` or `WEB_URL`, with dev-only token echo (`NODE_ENV !== 'production'`).

---

## 3. Unified Security, Auth, Tenancy & RBAC Model

The Golden Boilerplate merges `gestao-veiculos`'s hardened transport/session/boot security with `clinica-app`'s RBAC and DB-backed login lockout:

### Auth & Session Lifecycle

```mermaid
sequenceDiagram
  participant Client as Web App (via BFF)
  participant API as Fastify API
  participant DB as PostgreSQL

  Client->>API: POST /auth/login (email, password)
  Note over API: 1. IP + Account Rate Limit (@fastify/rate-limit)<br/>2. Check DB Lockout (5 fails/15m -> 401)<br/>3. bcryptjs.compare (10 rounds + dummy hash timing guard)
  API->>DB: Store sha256(32-byte random token) in sessions.token_hash
  API-->>Client: Set-Cookie: session (HttpOnly, SameSite=Lax, Secure, 7d) + csrf (readable)
  Client->>API: POST /lojas/:lojaId/resource (Cookie + x-csrf-token)
  Note over API: 4. CSRF onRequest hook (Origin + timingSafeEqual)<br/>5. authContext -> lookup sha256(cookie) + active membership<br/>6. requireTenant + RBAC permission key check
```

### Security Controls Matrix (Golden Boilerplate Baseline)

| Control | Source Repo | Exact Specification |
| --- | --- | --- |
| **Session Transport** | `gestao-veiculos` | `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` (prod/HTTPS) cookie; `x-session-id` accepted **only** when `NODE_ENV !== 'production'`. |
| **Session Storage** | `gestao-veiculos` | 32 random bytes (base64url); DB stores `sha256(token)` in `sessions.token_hash` (unique partial index). Raw token never persisted. |
| **Session Revocation** | `gestao-veiculos` | `/me/end`, `/me/end-all`, plus automatic revocation of all sessions on password change/reset (fixing `clinica-app`'s non-revoking reset). |
| **CSRF Defense** | `gestao-veiculos` | `onRequest` hook verifying `Origin`/`Referer` allowlist + `timingSafeEqual(cookie.csrf, header['x-csrf-token'])` on all unsafe methods. |
| **Password Hashing** | `gestao-veiculos` | `bcryptjs` 10 rounds (4 under Vitest) + dummy hash compare on missing user to prevent timing-based email enumeration. |
| **Rate Limiting & Lockout** | **Both** | `@fastify/rate-limit` (`global: false`, keyed via `CLIENT_IP_HEADER` / `TRUST_PROXY` — never `trustProxy: true`) **plus** DB-backed login lockout (inside a transaction to avoid races) surviving container restarts. |
| **Tenancy Isolation** | **Configurable** | Every read/write scoped by authenticated `tenantId` (`WHERE tenant_id = $1`). Standardize on **404** for foreign IDs (preventing existence enumeration, as in `clinica-app`'s `requireClinic` — fixing `clinica.ts`'s 403 drift) OR explicit **403** on tenant-prefixed URLs (`gestao-veiculos`), applied uniformly across **all** routes. |
| **RBAC Permissions** | `clinica-app` | `memberships(user_id, clinica_id, papel, ativo)` + pure domain `permissoesPadrao(papel)` (`libs/domain/src/index.ts`) permission-key map checked in every route and mirrored by `/me/permissoes` for UI nav filtering. |
| **Production Fail-Fast** | `gestao-veiculos` | `prod-config.ts` refuses boot in `NODE_ENV=production` if `DATABASE_URL`, `CORS_ORIGIN`, or active vendor secrets (e.g. billing webhook secret >= 32 chars, not dev value) are missing or insecure. Never echoes reset/invite tokens in prod. |
| **Logging & Privacy** | **Both** | Redacting Fastify logger; never log request bodies, passwords, tokens, or regulated PII/health/photo data (verified by automated log-leak tests like `plat-erros.test.ts`). |
| **Threat Model** | `gestao-veiculos` | Maintain a living `docs/08-threat-model.md` mapping trust boundaries, abuse paths, controls, and live verification evidence. |
