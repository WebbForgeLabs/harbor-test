# Harbor runbook

Operational guide for the Module Federation workspace. Architecture diagrams and the assessment framing live in the [repo root README](../README.md).

## What you see

- **Accounts.** Four companies, an intent topic, and a score from 0 to 100. A score of 70 or higher is in market. The fourth row (Cedar River Energy) shipped in a remote-only rebuild.
- **Ads.** Three campaigns. Spend is whole US dollars. The summary uses the reach of the campaign with the highest spend.
- **Summary.** `4 accounts in market · 64% reached` on the current Cloud seed.
- **Footer.** `Accounts local · Ads local` on the current Cloud seed. Each id comes from that remote’s `HARBOR_BUILD_ID`.

Routes are hashes: `#/accounts` and `#/ads`. No hash opens Accounts.

## Live Cloud URL

Shell #149 (`harbor-test` Zephyr project):

https://di-go-bolina-149-harbor-shell-harbor-test-webbfor-f26b00a01-ze.zephyrcloud.app/

## Prerequisites

- **Node 22+** and **npm** (verified on Node `v22.16.0`)
- A [Zephyr Cloud](https://zephyr-cloud.io/) account for production uploads (first build opens a browser login)
- Git commit history available to Zephyr for application identity

## Package layout

```mermaid
flowchart LR
  Shell["apps/shell"] -->|"remotes"| Accounts["apps/accounts"]
  Shell -->|"remotes"| Ads["apps/ads"]
  Accounts --> Domain["libs/domain"]
  Ads --> Domain
  Shell --> Domain
  Accounts --> Ui["libs/ui"]
  Ads --> Ui
  Shell --> Ui
```

| Path | Role |
| --- | --- |
| `apps/shell` | Host: hash routes, summary, footer |
| `apps/accounts` | Remote: exposes `./Page` and `./summary` |
| `apps/ads` | Remote: exposes `./Page` and `./summary` |
| `libs/domain` | Pure rules (score cut, reach pick, `formatSummary`) |
| `libs/ui` | Shared table / sheet |
| `scripts/mf-config.cjs` | Shared Rspack + `ModuleFederationPlugin` + optional `withZephyr()` |

## Ports

| App | Dev URL |
| --- | --- |
| Accounts | http://localhost:3011 |
| Ads | http://localhost:3002 |
| Shell | http://localhost:8080 |

Port `3001` is left free because it is often already taken.

## Install and run locally

```bash
cd harbor
npm install
```

Start remotes before the shell (three terminals):

```bash
npm run dev:accounts
npm run dev:ads
npm run dev:shell
```

Open http://localhost:8080.

### Entry and shared React

Each app’s webpack entry is `src/index.tsx`, which only does `import("./bootstrap")`. Render code lives in `src/bootstrap.tsx`. That async boundary is required when shared React is not `eager`. Dev also sets `lazyCompilation: false` in `scripts/mf-config.cjs` so Rspack serve does not break that boundary.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev:accounts` | Rspack serve for Accounts |
| `npm run dev:ads` | Rspack serve for Ads |
| `npm run dev:shell` | Rspack serve for Shell (localhost remotes) |
| `npm run build:accounts` | Production build + Zephyr upload (unless skipped) |
| `npm run build:ads` | Same for Ads |
| `npm run build:shell` | Same for Shell; resolves `zephyr:dependencies` |
| `npm run build` | Accounts → Ads → Shell |
| `npm run typecheck` | `tsc -p tsconfig.json --noEmit` |
| `npm test` | Vitest domain tests |
| `bash scripts/test-all.sh` | Typecheck + tests |

### Environment flags

| Variable | Effect |
| --- | --- |
| `HARBOR_BUILD_ID` | Value exposed by each remote’s `summary` (default `local`) |
| `HARBOR_SKIP_ZEPHYR=1` | Production Rspack build **without** uploading to Zephyr |
| `NODE_ENV=production` | Used by `rspack build --mode production`; enables `withZephyr()` unless skipped |

Example local production build without upload:

```bash
HARBOR_SKIP_ZEPHYR=1 npm run build:accounts
```

## Deploy on Zephyr Cloud

1. Commit on the branch Zephyr should associate with the apps (default: `main`).
2. Build **remotes first**, then the shell:

```bash
cd harbor
npm run build:accounts
npm run build:ads
npm run build:shell
# or: npm run build
```

3. The first upload may open a Zephyr login in the browser.
4. Open the **shell** URL Zephyr prints. Opening a remote root URL alone is only a smoke test; the assessment path is the composed shell.

Shell `package.json` declares:

```json
"zephyr:dependencies": {
  "accounts": "@harbor/accounts@workspace:*",
  "ads": "@harbor/ads@workspace:*"
}
```

Those UIDs resolve to the deployed `-harbor-accounts…` and `-harbor-ads…` apps.

## Remote-only rebuild (already proven)

Pattern (first proven against an earlier shell, still valid on #149):

1. Change data in `apps/accounts/src/accounts.ts`.
2. `HARBOR_BUILD_ID=accounts-2 npm run build:accounts`.
3. Reload the same shell URL. Do **not** rebuild shell or Ads.

Result: Accounts updates in place, Ads unchanged, summary and footer reflect the new Accounts build id.

## Checks

```bash
cd harbor
bash scripts/test-all.sh
```

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| Blank remote page, console `RUNTIME-005` / `loadShareSync` | Confirm `index.tsx` only async-imports `bootstrap.tsx`, and `lazyCompilation: false` is set for serve. |
| `ZE10018` / Zephyr auth missing | Run the build in an interactive terminal and complete the browser login. |
| Zephyr notice `005` about React Native `filename` | Config already sets `filename: "remoteEntry.js"`. Ignore if the upload succeeds. |
| Shell cannot resolve remotes on Cloud | Deploy Accounts and Ads before Shell; keep `zephyr:dependencies` keys aligned with MF remote names (`accounts`, `ads`). |
| `EADDRINUSE` on a port | Free the port or change it in that app’s `rspack.config.cjs` and the shell remotes map. |
| Wallet / `Cannot redefine property: ethereum` | Browser extension noise; unrelated to Harbor. |

## Security notes

Checked on 2026-12-06 against shell #149 and a test shell #155.

- **Secrets.** `gitleaks` over the full git history finds no leaks. The `secret-scan` workflow repeats that on every push and pull request. [`.gitleaks.toml`](../.gitleaks.toml) allowlists only the `cursor-<uuid>` session ids that the Cursor harness writes under `.tlc/harness/state/`.
- **Dependencies.** `npm audit --omit=dev` in `harbor/` reports 0 vulnerabilities.
- **Response headers (accepted risk).** The Cloud shell is served by Zephyr's shared edge and returns:
  - no `X-Frame-Options`, `Cross-Origin-Opener-Policy`, or `Cross-Origin-Resource-Policy`;
  - `Access-Control-Allow-Origin: *`;
  - a CSP that allows `unsafe-inline` and `unsafe-eval`.

  A `_headers` file in the shell build output was tried (shell #155) and Zephyr ignores it: the headers were identical to shell #149 and the file was served as a plain asset. Zephyr's docs do not describe a setting for response headers, and a nonce-based CSP is not possible on a static host.

  - **Why this is accepted.** Harbor has no login, API, database, or user data. The rows are invented and public, so clickjacking or cross-origin window access exposes nothing.
  - **Owner.** Diego Bolina.
  - **Revisit when** the app gains authentication or real data.
  - **How to close it.** Connect a Cloudflare zone to Zephyr (Bring Your Own Cloud), give the environment a custom domain, and add response-header Transform Rules there. Or ask Zephyr support whether environments can set headers.

## What this leaves out

No login, no API, no database, no chat. See [`.specs/features/harbor-workspace/spec.md`](../.specs/features/harbor-workspace/spec.md) and [`docs/adr/0001-rspack-module-federation.md`](../docs/adr/0001-rspack-module-federation.md).
