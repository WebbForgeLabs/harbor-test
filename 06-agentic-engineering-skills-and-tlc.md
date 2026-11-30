# 06 — Agentic Engineering, Skills & TLC Spec-Driven Architecture

> Both `gestao-veiculos` and `clinica-app` treat AI coding agents as **first-class engineering participants** governed by structured repository memory, vendored skills, EARS specifications, and deterministic Python verification gates. This document defines that complete agentic engineering layer for the boilerplate.

---

## 1. Repository Context & Memory Architecture

Instead of relying on ad-hoc chat prompts, both repositories persist architectural invariants, session handoffs, and learned lessons in four versioned layers:

| Layer | File(s) | Ownership & Purpose |
| --- | --- | --- |
| **Root Agent Charter** | `AGENTS.md` | Always-loaded concise map of *where code goes*, *invariants that cannot weaken*, *known traps*, *how to prove changes*, and *how to ship*. (Neither repo uses `CLAUDE.md`; `AGENTS.md` is the canonical root file.) |
| **Scoped IDE Rules** | `.cursor/rules/*.mdc` | `module-boundaries.mdc` (glob-scoped to `apps/**/*.{ts,tsx},libs/**/*.ts`), `pull-requests.mdc` (`alwaysApply: true` — adopt from GV into CA/boilerplate), and `harness-lessons.mdc` (`alwaysApply: true`, machine-synced — never hand-edit). |
| **Product Bets** | `.prd/<slug>.md` | Output of `tlc-prd`: settled product bets before any technical design begins. |
| **Durable Spec Memory** | `.specs/` | `STATE.md` (AD-NNN decision log + live session `Handoff`), `LESSONS.md` + `lessons.json` (Verifier-grounded lessons managed by `lessons.py`), and `.specs/features/<slug>/` (full spec-to-verification artifact chain). |

### `.specs/STATE.md` Pattern (Adopt `clinica-app`'s Rich AD-NNN Format)

Every significant feature or architectural choice appends an `AD-NNN` entry with:
- **Decision**, **Reason**, **Trade-off**, **Question and Answer** (user's exact decision), **Scope**, **Date**, **Status**, and **Feature Link** (`.specs/features/<slug>`).
- A live **`Handoff`** block tracking: `Feature`, `Phase/Task`, `Completed`, `In-progress`, `Next step`, `Blockers`, `Branch`, `Pending`, and `Known gaps`.

---

## 2. Complete Skills Catalog (17 Skills Across Both Repos + Global)

Fourteen skills are byte-identical across both `gestao-veiculos/.cursor/skills/` and `clinica-app/.cursor/skills/`. `gestao-veiculos` adds `codebase-health` and `security-release-verification` (also installed globally in `~/.cursor/skills/`), and `~/.cursor/skills/` adds `harness-init`.

**Boilerplate Standard:** Vendor all **16** repo-level skills in `.cursor/skills/` and keep `harness-init` globally installed.

| Category | Skill | Version / Source | Purpose & When to Invoke |
| --- | --- | --- | --- |
| **TLC Spec & PRD** | `tlc-prd` | v1.0.0 (Both) | Interviews a product idea into `.prd/<slug>.md` (Situation, Problem, Evidence, Journey states, Verdict). Strictly **zero** technology proposals; stops at verdict. |
| **TLC Spec & PRD** | `tlc-spec-driven` | v4.1.0 (Both) | 4-phase feature engineering workflow (`Specify -> Design -> Tasks -> Execute`) with EARS criteria, visual capture binding, independent verification, and 8 Python gate scripts. |
| **Architecture** | `create-adr` | Both | Writes immutable Architecture Decision Records (`docs/adr/NNNN-*.md`) capturing context, decision, rationale, and consequences. |
| **Architecture** | `create-rfc` | Both | Drafts structured Requests for Comments (`docs/rfc/`) for major proposals requiring stakeholder alignment before deciding. |
| **Architecture** | `technical-design-doc-creator` | Both | Interactive discovery to author comprehensive Technical Design Documents (`docs/tdd/`). |
| **Decomposition** | `domain-analysis` | Both | Strategic DDD mapping: bounded contexts, subdomains, and service boundaries. |
| **Decomposition** | `modular-decomposition` | Both | 5-step monolith-to-modular pipeline: sizing, shared domain detection, flattening, coupling analysis, domain grouping. |
| **Decomposition** | `legacy-migration-planner` | Both | Strangler-fig modernization planning (assessment, research, incremental slice plan, parity testing). |
| **Decision & Critique** | `grilling` | Both | Relentless design-tree interrogation using Cursor `AskQuestion` boxed choices across the entire frontier each round. |
| **Decision & Critique** | `grill-me` | Both | Slash-invoked entrypoint (`disable-model-invocation: true`) delegating to `grilling`; refuses to implement or skip past Design. |
| **Decision & Critique** | `the-fool` | v2.0.0 (Both) | Pure adversarial critique (pre-mortem, red team, Socratic, dialectic, evidence audit). Never proposes solutions. |
| **Decision & Critique** | `the-jury` | v1.0.0 (Both) | Spawns 3–5 blind subagent jurors that deliberate anonymously (anti-anchoring, anti-sycophancy) for <=2 rounds and emit one committed verdict with preserved dissent (`scripts/tally.py`). |
| **Security & Health** | `security-threat-model` | Both | Repo-grounded AppSec threat modeling: trust boundaries, assets, attacker capabilities, abuse paths, mitigations. |
| **Security & Health** | `security-release-verification` | GV + Global | 12-step pre-release security sign-off (OWASP Top 10:2025, OWASP LLM Top 10, `static-checks.sh`, `probe-web.sh`, `cross-tenant-sweep.mjs`, `purge-guard.sql`, `github-ci.sh`). |
| **Security & Health** | `codebase-health` | GV Only | Read-only 4-lens audit (security defects, justified refactors, rule consistency, library drift). Never edits code. |
| **Documentation** | `docs-writer` | Both | Consistent structure, tone, and technical accuracy for `/docs` and `README.md` (`references/style-guide.md`). |
| **Harnessing** | `harness-init` | Global Only | Interactive bootstrap wizard connecting any repo to `@tech-leads-club/harness-toolkit` (Cursor & Claude Code shims). |

---

## 3. Deep Dive: TLC PRD (`tlc-prd` v1.0.0)

`tlc-prd` sits **upstream** of technical design to prevent building the wrong thing:

- **Flow:** `Situation` (4 one-line facts: effort, open decision, in flight, at stake) -> `Problem` (typed as pain, absence, or construction; every abstraction pushed to a concrete number/name) -> `Evidence` (name the one number that would change the decision) -> `Journey` (product states only: empty, first-time, retry, half-finished, expired, unauthorized) -> `Cheaper than building it` -> `Verdict` (`build`, `build smaller/different`, `not now`, `do not build`).
- **Hard Guardrails:** No technology or architecture is proposed; skips PRD for trivial afternoon-reversible changes; outputs `.prd/<slug>.md` and stops until confirmed.

---

## 4. Deep Dive: TLC Spec-Driven Workflow (`tlc-spec-driven` v4.1.0)

`tlc-spec-driven` (by Felipe Rodrigues) is the core feature delivery engine used across both `gestao-veiculos` and `clinica-app`.

### 4.1 Four-Phase Lifecycle & Gates

```mermaid
flowchart LR
  Req["Feature Request + Optional Captures"] --> P1["Phase 1: SPECIFY (context.md + spec.md)"]
  P1 --> G1["Gate: validate_spec.py + User Approval Quote"]
  G1 --> P2["Phase 2: DESIGN (design.md)"]
  P2 --> P3["Phase 3: TASKS (tasks.md + Checks C1..Cn)"]
  P3 --> G2["Gate: validate_tasks.py --execute + User Approval Quote"]
  G2 --> P4["Phase 4: EXECUTE (Atomic Tasks + check_commit.py)"]
  P4 --> G3["Gate: check_proofs.py -> proofs.md"]
  G3 --> ParVerify["Parallel: Independent Verifier + Screens Sub-Agent"]
  ParVerify --> G4["Completion Gate: validate_verification.py"]
  G4 --> Learn["Verifier Findings -> lessons.py (.specs/lessons.json)"]
```

### 4.2 Auto-Sizing Depth

| Complexity | Heuristic | Active Phases |
| --- | --- | --- |
| **Small** | <= 3 files | Inline spec only |
| **Medium** | < 10 tasks | Brief spec; design & tasks implicit |
| **Large** | Multi-component | Full `spec.md` (with requirement IDs), `design.md`, full `tasks.md` |
| **Complex** | Ambiguity or new domain | Full suite + `Discuss` grill (`context.md`) + interactive UAT |

*Safety Valve:* If an inline execution plan expands beyond 5 steps, stop and formalize `tasks.md`.

### 4.3 The 7-Point Execution Contract

1. **Two Explicit User Approvals:** Ask every product decision first; record exact user quotes (`**Approved**: <date> - user: "<quote>"`) on both `spec.md` and `tasks.md`. Agents never fabricate approvals.
2. **Spec-Derived Tests:** Tests derive from EARS acceptance criteria (`WHEN ... THEN the system SHALL ...`, IDs `CATEGORY-NN`), never retroactively from implementation code. Includes a 9-dimension implicit-requirements sweep (persistence, auth, concurrency, errors, etc.).
3. **Atomic Commits & Unweakened Tests:** One Conventional Commit per task gated by the test runner. Deleting, skipping, or weakening a test to get green is forbidden.
4. **Proof-Backed Checks & Independent Verifier:** Every criterion maps to a check (`C1..Cn`) with an executable `Proof: run <name> | <expected line>`. After the last task, `check_proofs.py` writes `proofs.md`, and a **fresh independent Verifier** (author is never verifier) audits `HEAD` and writes `verification.md`.
5. **Visual Capture Binding:** Reference screenshots placed in `.specs/features/<slug>/captures/` bind the UI unless marked inspiration. A parallel **screens sub-agent** captures `.running.png` at the exact reference dimensions, writes a region/control/copy inventory (`screens.md`), and flags any `differs` row as `diverges` (max 2 rounds).
6. **Testable Rule Placement:** Every rule that changes what a user sees (filtering, sorting, searching, counting, formatting) must live in a layer reached by automated tests (`libs/domain`, `apps/api`, or pure `apps/web/lib` reducers).
7. **Local-Only Authorization:** Spec/task approval authorizes local commits only — `git push`, deploy, and production DB changes require separate explicit user go-ahead.

---

## 5. Deterministic Python Gate Scripts (`tlc-spec-driven/scripts/`)

All 8 scripts use **Python stdlib only** (zero pip dependencies), making every spec/verification rule deterministically enforceable rather than prompt-only:

| Script | When It Runs | Deterministic Failures Enforced |
| --- | --- | --- |
| `validate_spec.py` | Before presenting `spec.md` | Missing sections; criteria without `SHALL`; empty assumption cells; malformed IDs; unquoted/uncited binding captures; missing `## Differences from the source` or unconfirmed `AD-NNN` rows. Supports `--strict`. |
| `validate_tasks.py` | Before presenting & executing `tasks.md` | Task missing `Tests` or `Gate`; missing `## Checks`, `Proof:`, or `Build:`; `run` proof missing `Run` or expected output line; backward phase dependencies; diagram mismatch. `--execute` requires both `**Approved**` lines and runs `Build` baseline. |
| `check_commit.py` | Before every commit (or `commit-msg` hook) | Enforces Conventional Commits 1.0.0 (type, lowercase summary, no trailing period, `!` requires `BREAKING CHANGE:`). Prints remaining post-task steps so they survive context compaction. |
| `check_proofs.py` | After final task & after fixes | Runs every `Run <name>` group and `Build` command at `HEAD`; requires expected words in order on a single output line (preventing empty test filters from passing); verifies `.running.png` existence and `screens.md` `matches` rows; writes `proofs.md`; fails on dirty git tree. |
| `validate_verification.py` | Final completion gate | Requires `verification.md` + `proofs.md` at current `HEAD` with clean tree; every check `pass` and verified; zero open findings (non-empty `Closed`); `screens.md` all `matches` at 1x/2x/3x scale and <= 2 rounds; walk proofs attested; warns on `self-verified`. |
| `lean_config.py` | Shared library | Single source of truth for `Run`/`Proof` syntax, binding-source parsing, screen-criterion detection, and approval regex across all gate scripts. |
| `lessons.py` | After Verifier findings | Manages `.specs/lessons.json` -> renders `.specs/LESSONS.md`. Requires `--source` grounding (exit 2 without); promotes `candidate -> confirmed` after 2 distinct features within 45 days; quarantines after 2 penalties. Only `confirmed` lessons load at Specify/Design. |
| `selftest.py` | After editing gate scripts/templates | Mutation-tests the gate scripts themselves against `scripts/fixtures/`, requiring every mutant to be killed. |

> **Important Distinction:** `.specs/lessons.json` (`lessons.py`) is the **TLC Spec-Driven Verifier lessons layer** (loaded at Specify/Design). It is completely separate from `.tlc/harness/state/lessons.json` (the **Harness runtime gate-failure lessons layer** synced into `.cursor/rules/harness-lessons.mdc`, covered in Document 07).
