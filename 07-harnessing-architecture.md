# 07 — TLC Harnessing Architecture (`@tech-leads-club/harness-toolkit`)

> While `tlc-spec-driven` governs *how features are planned and verified*, the **TLC Harness Toolkit** (`@tech-leads-club/harness-toolkit`) is the **runtime enforcement layer** that intercepts IDE agent tool calls, shell commands, subagent spawns, and turn completions across both **Cursor** and **Claude Code**.

---

## 1. Why Harnessing Exists

Prompt instructions in `AGENTS.md` are advisory — models can forget them after compaction, skip test suites, leak secrets, loop on failing edits, or spawn subagents with unapproved models. The TLC Harness solves this with **out-of-band deterministic hooks** owned exclusively by the human operator (agents are blocked from editing `.tlc/harness/` or hook shims).

---

## 2. Two-Tier Configuration & Hook Shim Architecture

The harness layers **global user policy** (`~/.tlc/harness/config.json`) underneath **repository-specific policy** (`<repo>/.tlc/harness/config.json`), executed through provider shims calling `$HOME/.tlc/harness/bin/tlc-exec.mjs` (Bun-first ~1 ms per hook, Node 24+ fallback ~27 ms per hook).

```mermaid
flowchart TB
  subgraph providers ["IDE Agent Providers (Gitignored Local Shims)"]
    CursorHooks[".cursor/hooks.json (9 Hook Events)"]
    ClaudeHooks[".claude/settings.json (6 Hook Events)"]
  end

  CursorHooks --> Exec["tlc-exec.mjs shim (Bun ~1ms / Node ~27ms)"]
  ClaudeHooks --> Exec

  subgraph policyLayers ["Operator-Owned Policy (Read-Only to Agents)"]
    GlobalCfg["~/.tlc/harness/config.json (Global Mode, Subagents, Comments, Shell, Intelligence)"]
    RepoCfg[".tlc/harness/config.json (Versioned: codePaths, grind, planGate, rules)"]
    RepoRules[".tlc/harness/rules/*.md (Declarative Operator Rules)"]
  end

  Exec --> policyLayers

  subgraph runtimeActions [Deterministic Runtime Controls]
    PreTool["tool-before: Safety Floor + Subagent requireModel + Stall Detection + Secret Redaction"]
    StopLoop["stop (120s, loop_limit=5): Grind Loop + PlanGate + Operator Rules + Comment Gate + ShipGate"]
    LessonsLoop["sessionStart / sessionEnd: Record -> Inject -> Grade -> Garden -> Auto-Sync"]
  end

  Exec --> runtimeActions
  LessonsLoop --> SyncMdc[".cursor/rules/harness-lessons.mdc (Durable Cursor Rule)"]
```

### Wired Hook Events (Verified in Both Repos)

| Lifecycle Stage | Cursor (`.cursor/hooks.json`) | Claude Code (`.claude/settings.json`) | Shim Handler |
| --- | --- | --- | --- |
| Session open | `sessionStart` (10s) | `SessionStart` | `shim session-start` |
| Session close | `sessionEnd` (10s) | `SessionEnd` | `shim session-end` |
| Before tool / shell / MCP / file read | `preToolUse`, `beforeShellExecution`, `beforeMCPExecution`, `beforeReadFile` (5–10s) | `PreToolUse` | `shim tool-before` |
| Subagent launch | `subagentStart` (5s) | `SubagentStart` | `shim subagent-start` |
| Turn completion | `stop` (120s, `loop_limit: 5`) | `Stop` | `shim stop` |
| Post-response | `afterAgentResponse` (`AgentResponse`, 5s) | `MessageDisplay` | `shim response-after` |

> **Git Hygiene:** `.tlc/harness/config.json` and `.tlc/harness/rules/*.md` are **committed** to the repo. `.tlc/harness/state/`, `.cursor/hooks.json`, and `.claude/settings.json` are **gitignored** because shims contain machine-specific `$HOME` paths and `state/` holds ephemeral local telemetry.

---

## 3. The Non-Configurable Safety Floor

Always active in every harnessed repo (cannot be disabled via `config.json`):

| Floor Rule | What It Blocks |
| --- | --- |
| `outside-project-destruction` | Destructive commands whose resolved target falls outside the repo root and OS temp dir. |
| `unprovable-destruction` | Destructive verbs whose target path cannot be statically resolved. |
| `secret-access` | Reading `.env`, `~/.ssh`, `~/.aws`, `*.pem`, etc. (`.env.example` is explicitly allowed). |
| `history-rewrite` | `git push --force` (`--force-with-lease` is allowed). |
| `machine-control` | `shutdown`, `reboot`, `halt`, `poweroff`. |
| `policy-surface-write` | Any agent attempt to modify or tamper with `.tlc/harness/` policy/state. |
| `wiring-tamper` | Any agent attempt to modify or bypass `.cursor/hooks.json` or `.claude/settings.json`. |

Additionally, `secrets.redactOutput` masks detected secrets in tool outputs by default.

---

## 4. Core Runtime Mechanisms

### 4.1 Global Policy Layer (`~/.tlc/harness/config.json`)

Observed active configuration across this workspace:

- **Posture (`mode: "solo"`):** Hardens `ask` operator rules into `deny` for autonomous execution (`paired`, `solo`, `focus`).
- **Subagent Model Governance (`subagents`):**
  - `requireModel: true`, `blockMode: "deny"`, `readOnlyTypes: ["explore"]`. Any `Task` spawn omitting an explicit `model` slug is immediately denied at `preToolUse` (preventing silent fallback to weak/unintended models).
  - Optional `enforceAllowlist` + `allowedModels` + `blockParentFast` can restrict allowed model slugs and block spawns from Fast mode.
- **Comment Policy (`comments`):** `enabled: true`, `mode: "declared"`, `onViolation: "followup"`. Blocks narrating/redundant comments and requires test comments to declare intent (`why:`, `hazard:`, `invariant:`).
- **Shell Guardrails (`shell`):** `catastrophicAsk: true` (`rm -rf`, `drop db`, force push) and `stallDetection: true` (`stallRepeatThreshold: 3` blocks repeating the exact same shell command 3 times).
- **Intelligence Layer (`intelligence`):** `gapFeedback`, `failureClassification`, `progressiveHandoff`, `progressiveContext`, `autopilot`, and `lessons` (`maxInjectSession: 5`, `maxInjectRetry: 8`, `maxCharsSession: 900`, `maxCharsRetry: 1400`, `promoteHitCount: 2`, `decayLambda: 0.02`, `projectBoost: 1.5`, `gardenOnSessionEnd: true`).

### 4.2 Repo Policy Layer (`.tlc/harness/config.json`)

Comparing the two repositories highlights a critical boilerplate lesson:

| Setting | `gestao-veiculos` | `clinica-app` | Golden Boilerplate Target |
| --- | --- | --- | --- |
| `codePaths` | `js`, `tests`, `scripts`, `supabase`, `src`, `apps`, `libs`, `packages` | `apps`, `libs`, `scripts`, `docs`, `packages` | `["apps", "libs", "scripts", "packages"]` |
| `grind.enabled` | `true` (`appendFiles: "never"`) | `true` (`appendFiles: "never"`) | `true` (`appendFiles: "never"`) |
| `grind.testCommand` | `["bash", "/Users/.../gestao-veiculos/scripts/test.sh"]` *(absolute path + legacy macOS-only MVP — known drift!)* | `["bash", "scripts/test-all.sh"]` *(relative, portable)* | `["bash", "scripts/test-all.sh"]` |
| `planGate.enabled` | `true` | `true` | `true` |
| `rules.enabled` | `true` | `true` | `true` |

### 4.3 Grind Loop, PlanGate & ShipGate

- **Grind Loop:** When code changes under `codePaths`, the `stop` hook automatically runs `grind.testCommand` (and optional `lintCommand`). If it fails, the harness injects a follow-up forcing the agent to diagnose and fix before ending the turn (up to `loop_limit: 5`).
- **Stagnation Detection (Always On):** If the **exact same validation failure fingerprint** repeats twice, the harness injects `[stagnation/active/core]` instructing the agent to diff its last edit against gate output, change approach, or escalate with `BLOCKED / TRIED / NEED` instead of retrying identical patches.
- **PlanGate (`planGate.enabled`):** Verifies the actual diff aligns with the declared `HARNESS_PLAN`.
- **ShipGate (`shipGate.enabled`, optional):** Intercepts explicit `HARNESS_SHIP_CLAIM: ...` markers (ignoring casual "done" prose) and blocks shipping claims if required evidence is missing or the diff is empty.

### 4.4 Declarative Operator Rules (`.tlc/harness/rules/*.md`)

Operators can drop lightweight Markdown rules with YAML frontmatter:

```markdown
---
on: stop
require:
  - command(scripts/test-all.sh) since session
otherwise: follow-up
---

Run `bash scripts/test-all.sh` before ending the session.
```

- **Triggers (`on`):** `stop`, `commit`, `push`, `pr-open`, `tool(x)`, `command(x)`.
- **Proofs (`require`):** `command(x)`, `subagent`, `gate`, `file` scoped `since HEAD` or `since session`. Proofs are observed directly by the harness (agents cannot forge them; new commits invalidate `since HEAD`).
- **Actions (`otherwise`):** `deny`, `ask` (hardened to `deny` in `solo`/`focus`), `follow-up`, `warn`.
- **Design Caveat Learned from `gestao-veiculos`:** `suite-mvp.md` matched the literal string `scripts/test.sh` on `stop` (so `npm test` did not satisfy it, and it fired even on pure documentation turns). In new projects, rely on `grind` for code-triggered tests and reserve `on: stop` rules for universal session invariants.

### 4.5 Closed-Loop Self-Learning Lessons (`intelligence.lessons`)

1. **Record:** When a grind gate fails twice with the same fingerprint, a `candidate` lesson is upserted into `.tlc/harness/state/lessons.json`.
2. **Inject:** On `sessionStart` and `stop` retries, top-ranked lessons are injected under character budgets (`900` / `1400` chars).
3. **Grade:** The next gate run grades injected lessons as `helped` (passed) or `neutral` (failed).
4. **Garden:** On `sessionEnd`, lessons promote (after `2` distinct sessions), decay (`0.02`), quarantine, or prune.
5. **Durable Cursor Sync (`syncRulesFile: auto`):** Because Cursor discards `additional_context` returned by `sessionStart`, the harness renders active lessons to `.tlc/harness/lessons.md` and syncs them into `.cursor/rules/harness-lessons.mdc` (`alwaysApply: true`). For Claude Code, it appends an import line to `CLAUDE.md`.

---

## 5. Bootstrapping a New Project with `harness-init`

Every new repository created from the boilerplate connects to the global harness via the global **`harness-init`** skill:

1. Verify runtime health: `tlc harness doctor` and `tlc harness help init`.
2. Detect installed providers (`CURSOR_CONFIG_DIR` / `CLAUDE_CONFIG_DIR`) and Bun vs Node runtime.
3. Walk through capabilities (`projectName`, `codePaths`, posture mode, `grind.testCommand`, `planGate`, `rules`, `comments`, `subagents`, `shipGate`).
4. Write `.tlc/harness/config.json` via `tlc harness init --write --stdin-json` and generate gitignored `.cursor/hooks.json` + `.claude/settings.json` shims.
5. Confirm `.tlc/harness/state/` is in `.gitignore`, run `tlc harness lessons sync-rules`, and verify with `tlc harness status` + `tlc harness doctor`.
6. Restart the IDE session and confirm `TLC_ACTIVE` on the next turn.
