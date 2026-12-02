# Harbor

A two-page workspace. Accounts and Ads are separate builds. The shell loads both and prints one summary line.

The split follows a public product boundary. [DemandScience](https://demandscience.com/solutions/) sells data and advertising packaged together or on their own. [Valor's Terminus case study](https://valor-software.com/projects/terminus) is the same split inside one platform: the account list and the ad report used to share a codebase, then shipped apart. Terminus merged into DemandScience on 12 November 2024. Harbor uses invented rows and does not wear either name.

## Live Cloud URL

Shell #94 (loads Accounts and Ads from Zephyr):

https://di-go-bolina-94-harbor-shell-agentic-boilerplate--f67ec29a0-ze.zephyrcloud.app/

## What you see

- **Accounts.** Four companies, an intent topic, and a score from 0 to 100. A score of 70 or higher is in market. The fourth row (Cedar River Energy) shipped in a remote-only rebuild.
- **Ads.** Three campaigns. Spend is whole US dollars. The summary uses the reach of the campaign with the highest spend.
- **Summary.** `4 accounts in market · 64% reached` on the current Cloud seed.
- **Footer.** `Accounts accounts-2 · Ads local`. Each id comes from that remote. Ads stayed on `local` because only Accounts was rebuilt.

Routes are hashes: `#/accounts` and `#/ads`. No hash opens Accounts.

## Why the pieces are separate

The shell is the frame. Accounts owns the list and the in-market count. Ads owns the campaigns and the reach percent. Zephyr rewrites the shell's remote URLs from `localhost` to the Cloud deploys, so a new account list can ship without rebuilding the shell or the ads page.

## Run it locally

```bash
cd harbor
npm install
npm run dev:accounts
npm run dev:ads
npm run dev:shell
```

Open http://localhost:8080. Accounts serves on port 3011, Ads on 3002. Port 3001 is left free because it is often already taken.

## Deploy on Zephyr Cloud

The repo must have a commit. Zephyr reads it. Build the remotes first:

```bash
cd harbor
npm run build
```

Each config is wrapped with `withZephyr()`. The first build asks you to log in. Zephyr prints a URL per app. Open the shell URL. The footer build ids stay `local` unless you set `HARBOR_BUILD_ID` for that build.

## The remote-only rebuild

Already run against shell #94:

1. Added Cedar River Energy in `apps/accounts/src/accounts.ts`.
2. `HARBOR_BUILD_ID=accounts-2 npm run build:accounts` (Accounts #95).
3. Reloaded the same shell URL. Did not rebuild the shell or Ads.

Result: the fourth company shows up, the ads table is unchanged, the summary moves to `4 accounts in market · 64% reached`, and the footer shows `Accounts accounts-2 · Ads local`.

## What this leaves out

No login, no API, no database, no chat. Those are recorded in `.specs/features/harbor-workspace/spec.md` and in `docs/adr/0001-rspack-module-federation.md`. The Next.js golden boilerplate does not host Module Federation remotes the way this assessment is graded. The rules for the summary still live in `libs/domain`, which is the part of that guide that applies here.

## Checks

```bash
bash scripts/test-all.sh
```
