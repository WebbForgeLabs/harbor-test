# Harbor

Harbor is a small Module Federation workspace for a Zephyr Cloud assessment. A **shell** hosts two independently built remotes — **Accounts** and **Ads** — so each product surface can ship without rebuilding the others.

The UI uses invented ABM-style rows. The two-page split mirrors a public product boundary ([DemandScience](https://demandscience.com/solutions/) packages data and advertising together or alone; [Valor’s Terminus case study](https://valor-software.com/projects/terminus) describes the same split inside one platform). Harbor does not use either product name in the UI.

Branch: **`harbor-workspace`**.

## Live Cloud URL

Shell #94 (resolves Accounts and Ads from Zephyr):

https://di-go-bolina-94-harbor-shell-agentic-boilerplate--f67ec29a0-ze.zephyrcloud.app/

Current seed after a remote-only Accounts rebuild: summary `4 accounts in market · 64% reached`, footer `Accounts accounts-2 · Ads local`.

## Quick start

Requires **Node 22+** and **npm** (verified on Node `v22.16.0`).

```bash
git checkout harbor-workspace
cd harbor
npm install
```

Run each app in its own terminal:

```bash
npm run dev:accounts   # http://localhost:3011
npm run dev:ads        # http://localhost:3002
npm run dev:shell      # http://localhost:8080
```

Open **http://localhost:8080**. Routes are hashes: `#/accounts` (default) and `#/ads`.

Full runbook (scripts, env flags, deploy, troubleshooting): [`harbor/README.md`](harbor/README.md).

## Architecture

### Runtime composition

The shell loads remote pages and summary modules at runtime. Shared React is a singleton. Summary math lives in `libs/domain` (pure TypeScript, unit-tested).

```mermaid
flowchart TB
  Browser["Browser"] --> Shell["shell host"]
  Shell -->|"import accounts/Page and summary"| Accounts["accounts remote"]
  Shell -->|"import ads/Page and summary"| Ads["ads remote"]
  Accounts --> Domain["libs/domain"]
  Ads --> Domain
  Shell --> Domain
  Accounts --> Ui["libs/ui"]
  Ads --> Ui
  Shell --> Ui
```

### Zephyr deploy and remote-only update

Production builds wrap each Rspack config with `withZephyr()`. Remotes publish first; the shell’s `zephyr:dependencies` resolve their Cloud `remoteEntry.js` URLs. Rebuilding only Accounts updates the live shell without a shell or Ads rebuild.

```mermaid
sequenceDiagram
  participant Dev
  participant Zephyr
  participant Shell
  participant Accounts
  participant Ads
  Dev->>Accounts: npm run build:accounts withZephyr
  Dev->>Ads: npm run build:ads withZephyr
  Dev->>Shell: npm run build:shell resolves remotes
  Shell->>Zephyr: load remoteEntry for accounts and ads
  Dev->>Accounts: rebuild only with HARBOR_BUILD_ID
  Shell->>Accounts: new version without shell rebuild
```

Why Rspack MF instead of the Next.js golden boilerplate: [`docs/adr/0001-rspack-module-federation.md`](docs/adr/0001-rspack-module-federation.md).

## Repo map

| Path | Role |
| --- | --- |
| [`harbor/apps/shell`](harbor/apps/shell) | Host: hash routes, summary line, footer build ids |
| [`harbor/apps/accounts`](harbor/apps/accounts) | Remote: account table, in-market count, build id |
| [`harbor/apps/ads`](harbor/apps/ads) | Remote: campaigns table, reach percent, build id |
| [`harbor/libs/domain`](harbor/libs/domain) | Pure rules: score cut 70, highest-spend reach, summary sentence |
| [`harbor/libs/ui`](harbor/libs/ui) | Shared `Sheet` / `DataTable` styles |
| [`.specs/features/harbor-workspace`](.specs/features/harbor-workspace) | Spec and acceptance criteria |
| [`docs/adr/0001-rspack-module-federation.md`](docs/adr/0001-rspack-module-federation.md) | Stack decision |

## Checks

```bash
cd harbor
bash scripts/test-all.sh
```

Runs `tsc --noEmit` and the domain Vitest suite.

## Out of scope

No login, BFF, Postgres, or chat. Those belong to the optional boilerplate docs below, not to this assessment app.

## Related boilerplate reference (optional)

The numbered docs describe a **separate** Next.js / Fastify / Postgres golden boilerplate synthesized from other repos. They are not the Harbor runtime.

| Document | Scope |
| --- | --- |
| [`01-monorepo-and-architecture.md`](./01-monorepo-and-architecture.md) | Nx monorepo boundaries |
| [`02-frontend-architecture.md`](./02-frontend-architecture.md) | Next.js App Router + BFF |
| [`03-backend-domain-data-security.md`](./03-backend-domain-data-security.md) | Fastify, domain, Postgres |
| [`04-testing-qa-and-ci-devops.md`](./04-testing-qa-and-ci-devops.md) | Test pyramid and CI |
| [`05-ai-runtime-infrastructure.md`](./05-ai-runtime-infrastructure.md) | Optional in-app assistant |
| [`06-agentic-engineering-skills-and-tlc.md`](./06-agentic-engineering-skills-and-tlc.md) | TLC skills and gates |
| [`07-harnessing-architecture.md`](./07-harnessing-architecture.md) | Harness toolkit |
| [`08-boilerplate-bootstrap-blueprint.md`](./08-boilerplate-bootstrap-blueprint.md) | Bootstrap playbook |
