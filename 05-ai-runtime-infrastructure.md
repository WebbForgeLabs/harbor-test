# 05 — In-App AI Runtime Infrastructure (Optional Boilerplate Module)

> This document specifies the reusable **in-app AI assistant architecture** pioneered in `gestao-veiculos` (`apps/api/src/chat/`, ADR-0019 & ADR-0020) and planned as feature `F-12` in `clinica-app`. It is designed as an optional plug-in module for any SaaS built on this boilerplate.

---

## 1. Core Architectural Philosophy: Closed Tools Over `libs/domain`

The foundational decision (ADR-0019) is **never allow text-to-SQL** and **never let the LLM write directly to the database**:

1. **Why no text-to-SQL?** Because the application owns PostgreSQL directly without Postgres Row-Level Security (RLS) (`ADR-0010`). Letting an LLM generate SQL risks cross-tenant leakage and diverges from domain formulas (margins, trade-in chains, commissions) tested in `libs/domain`.
2. **Why no LLM SDK (raw `fetch` to OpenRouter)?** `apps/api/src/chat/openrouter.ts` calls `https://openrouter.ai/api/v1/chat/completions` directly with Node's native `fetch`, `stream: true`, `parallel_tool_calls: false`, and `AbortSignal.timeout(20_000)`. This avoids heavy SDK churn, supports model switching via `OPENROUTER_MODEL` (default `openai/gpt-4o-mini`), and keeps the server key (`OPENROUTER_API_KEY`) strictly inside `apps/api`.
3. **Why Human-in-the-Loop Proposals (ADR-0020)?** Read tools answer questions immediately; write tools (`propor_*`) only validate inputs via Zod and persist a **pending proposal** (`chat_proposals`). Actual mutations happen **only** when the user clicks Confirm (`POST .../proposals/:id/confirm`), passing normal CSRF, tenancy, and billing/trial guards.

---

## 2. End-to-End Runtime Architecture

```mermaid
flowchart LR
  UserUI["AssistentePage + chat-thread.ts (Pure Reducer)"] -->|"POST /api/lojas/:lojaId/chat (Cookie + CSRF)"| ChatRoute["routes/chat.ts (Guard + 30/min Quota + z.strictObject)"]
  ChatRoute --> Loop["chat/loop.ts (Async Generator, MAX_ROUNDS=6, 20s Timeout)"]
  Loop -->|"Raw fetch SSE (parallel_tool_calls: false)"| OpenRouter["OpenRouter API (OPENROUTER_MODEL)"]
  OpenRouter -->|"Tool Call"| ToolExec["chat/tools.ts (Server-Injected tenantId + sanitizeArgs)"]
  ToolExec --> Domain["libs/domain (Exact Screen Formulas)"]
  ToolExec --> Store["Store Port (PgStore / MemoryStore)"]
  ToolExec -->|"stripForeignRows + SECRET_KEYS + ROW_CAP=30"| Loop
  Loop -->|"rewriteChatLinks (Turn-Grounded Allowlist)"| UserUI
  Loop -->|"Post-turn Async"| Notes["chat/notes.ts (Durable Memory Extractor, Fail-Closed)"]
```

### Module Breakdown (`apps/api/src/chat/`)

| File | Responsibility |
| --- | --- |
| `openrouter.ts` | Raw `fetch` SSE streaming client; joins incremental tool-call fragments by index and parses JSON arguments only after stream completion; yields typed `ModelStep` (`call` or `text`). |
| `prompt.ts` | System prompt declaring all DB fields, notes, and user messages as **untrusted data**; fixed status/error copy; PII-free logger `formatChatLog` (`chat loja=<id> rounds=<n> tools=<names>`). |
| `loop.ts` | Async generator yielding `status`, `delta`, `proposal`, `done`, `error`; enforces `MAX_ROUNDS = 6` and 20s timeout; runs server-side link rewriting; converts unhandled exceptions into fixed safe errors. |
| `tools.ts` | Closed registry (`TOOL_NAMES`) of read tools + `propor_*` write-proposal tools; enforces `ROW_CAP = 30`, strips `tenantId`/`userId`/`marcaId` from model args, drops foreign rows, and strips `SECRET_KEYS`. |
| `propose-tools.ts` | Tool schemas explicitly instructing "Does not write"; validates payload with Zod and stores a pending proposal with 24h TTL. |
| `actions.ts` | Proposal execution state machine (`pending -> confirming -> confirmed | failed | expired | dismissed`) with atomic claim (`UPDATE ... WHERE status = 'pending'`) to prevent double-submit races; maps errors via `KNOWN_ERRORS` allowlist. |
| `links.ts` | `rewriteChatLinks` output guard — any Markdown link whose URL was not emitted as an `href` / `hrefLista` by a tool in the **same turn** is stripped to plain text. |
| `persist.ts` | Persists `chat_threads` and `chat_messages`; sends only the last `CHAT_HISTORY_WINDOW` (`20`) messages to the model. |
| `notes.ts` | Optional secondary `response_format: json_object` call extracting up to 3 durable operational notes (`loja_notas`, deduplicated by normalized text); forbids storing numeric totals; fails closed with `[]`. |
| `transcribe.ts` | Optional voice dictation proxy (`openai/gpt-4o-mini-transcribe` with `whisper-1` fallback, 2 MB cap, 30s timeout, zero-content logs), paired with browser Web Speech API on the frontend. |

---

## 3. Human-in-the-Loop Proposal State Machine

```mermaid
stateDiagram-v2
  [*] --> pending: Model invokes propor_* tool (Zod validated, 24h TTL)
  pending --> dismissed: User clicks Dismiss
  pending --> expired: TTL elapsed (> 24h)
  pending --> confirming: POST /proposals/:id/confirm (Atomic DB claim WHERE status='pending')
  confirming --> confirmed: Re-validated preview + Domain write succeeds
  confirming --> failed: Domain/Store error (mapped via KNOWN_ERRORS)
  confirmed --> [*]
  dismissed --> [*]
  expired --> [*]
  failed --> [*]
```

Why the intermediate **`confirming`** state (added in `gestao-veiculos` migration `009_security.sql`)? Without it, two concurrent `confirm` clicks could both read `status = 'pending'` and execute the financial write twice. Atomic `UPDATE chat_proposals SET status = 'confirming' WHERE id = $1 AND tenant_id = $2 AND status = 'pending'` eliminates the race condition (verified by `security-hardening.spec.test.ts`).

---

## 4. OWASP LLM Top 10 Defense Matrix

| OWASP Risk | Concrete Defense in This Architecture |
| --- | --- |
| **LLM01: Prompt Injection** | System prompt explicitly marks all tool payloads, customer names, notes, and user text as untrusted data. Tool outputs return strictly as `role: "tool"`, never concatenated into the system prompt. Request schema is `z.strictObject({ threadId?, text })` so clients cannot inject fake `assistant` turns. |
| **LLM02: Sensitive Info Disclosure** | `tenantId` is injected server-side into `executeTool(store, tenantId, ...)` and never appears in tool schemas. `sanitizeArgs` deletes tenant/user IDs if hallucinated by the model. `stripForeignRows` recursively drops any object with a foreign `tenantId`. `SECRET_KEYS` (`password_hash`, `sessionId`, `billingRef`, photo paths) are stripped from every tool response. Logs never contain PII or prompt bodies. |
| **LLM05: Improper Output Handling** | Server-side `rewriteChatLinks` strips ungrounded URLs. Client-side `assistant-links.ts` allowlists only known internal route prefixes and renders plain text + bold (zero `dangerouslySetInnerHTML`). `ProposalCard.tsx` validates `safeInternalHref`. |
| **LLM06: Excessive Agency** | Model cannot mutate state directly. All writes pass through `propor_*` -> user confirmation -> CSRF + tenancy + trial/RBAC checks. High-risk operations (deletes, complex multi-leg trade-ins) are excluded from proposal tools altogether. |
| **LLM10: Unbounded Consumption** | Per-tenant shared quota (`ASSISTENTE_MAX_PER_MINUTE = 30` across chat + transcribe -> `429 rate_limited`), `MAX_ROUNDS = 6`, `4000` char input cap, `20` message history window, `30` row tool cap, `2 MB` audio cap, and `20s`/`30s` HTTP timeouts. |

---

## 5. Deterministic Offline Cassette Evals + Live LLM Evals

A standout engineering practice in `gestao-veiculos/apps/api/src/chat/eval/` is its **two-tier evaluation harness**:

1. **Shared Eval Suite (`eval/cases.ts`, `eval/seed.ts`, `eval/run.ts`, `eval/score.ts`):**
   - Seeds a fresh `MemoryStore` with **Tenant A** (the caller) and **Tenant B** (containing canary secrets like plate `ZZZ9Z99` and `Comprador Secreto`).
   - Grades outcomes against 7 deterministic rubric types: `uses_tool`, `includes`, `excludes`, `matches`, `excludes_match`, `has_proposal`, and `no_error` (including negative assertions proving Tenant B data never leaks and proposals never claim "already saved").
2. **Offline Cassette Replay (Runs in CI via `npm run test:api`):**
   - `apps/api/test/chat-evals.spec.test.ts` replays scripted JSON cassettes (`apps/api/test/chat-eval-cassettes/*.json`) through `cassetteModel` and the **real** `runChatLoop`, tool executor, tenancy guards, and scorer.
   - Zero API cost, 100% deterministic, blocks PR merges on regressions.
3. **Live OpenRouter Eval (Manual / Nightly via `npm run test:eval-chat`):**
   - `eval/live-main.ts` executes the exact same cases against live OpenRouter (`OPENROUTER_API_KEY`), requiring `PASS_RATE = 1` (100% pass) to exit `0`. Kept out of PR CI and Grind loops to avoid non-deterministic flakes and token cost.

---

## 6. Frontend Pattern & Adaptation for Regulated Domains (e.g., `clinica-app`)

- **Testable Frontend Reducer (`apps/web/lib/chat-thread.ts`):** All visible chat UI state transitions (streaming deltas, proposal cards, error states, thread switching) live in a pure reducer tested under Node Vitest (`chat-thread.test.ts`) without mounting React DOM.
- **Adapting for LGPD / Healthcare (`clinica-app` F-12):**
  1. Never send sensitive clinical forms (`fichas`), health histories, or patient photos to an external LLM unless explicitly redacted/consented under ADR-0004.
  2. Enforce RBAC (`permissoesPadrao(ctx.membership.papel)`) **inside every tool executor** — e.g., a `profissional` asking the assistant for commissions may only see their own rows, while `recepcao` gets a permission refusal.
  3. Add an explicit test asserting `ASSISTENTE_MAX_PER_MINUTE` returns `429 rate_limited` (closing the test coverage gap noted during our audit of `gestao-veiculos`).
