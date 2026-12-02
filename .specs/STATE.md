# State

## Decisions

### AD-001 — Rspack Module Federation instead of the Next.js golden boilerplate

- **Decision**: Harbor is three Rspack apps (`shell`, `accounts`, `ads`) plus `libs/domain` and `libs/ui`. Production builds call `withZephyr()`.
- **Reason**: The assessment asks for Zephyr's default Cloud and Module Federation. Zephyr's current guide for that path is Rspack. The golden boilerplate's Next.js BFF, Fastify API, and Postgres do not deploy as federated remotes.
- **Trade-off**: This repo does not get the boilerplate's auth, CSP nonce, or same-origin BFF. Those stay out of scope in the spec.
- **Question and Answer**: User: "Build this following our guides, skills, TLC skills, and our harnessing." The guides describe the Next.js SaaS. The assessment and the locked plan require Zephyr. The guides still apply to testable domain rules, an ADR, `.specs/`, and the harness grind command.
- **Scope**: `harbor/`, `.specs/features/harbor-workspace/`, `.tlc/harness/config.json`, `docs/adr/0001-rspack-module-federation.md`.
- **Date**: 2026-11-30
- **Status**: Accepted
- **Feature Link**: `.specs/features/harbor-workspace`

### AD-002 — In-market cut and summary reach

- **Decision**: A score of 70 or higher is in market. The summary reach is the reach percent of the campaign with the highest spend. Ties keep the earlier row.
- **Reason**: The summary sentence needs one count and one percent. The locked plan named the sentence shape and the 0–100 score, and left the cut to the build.
- **Trade-off**: 70 is a demo threshold, not DemandScience's DS-IQ formula.
- **Question and Answer**: User delegated the build on 2026-11-30.
- **Scope**: `harbor/libs/domain`
- **Date**: 2026-11-30
- **Status**: Accepted
- **Feature Link**: `.specs/features/harbor-workspace`

## Handoff

- **Feature**: harbor-workspace
- **Phase/Task**: Wrap-up
- **Completed**: Spec, ADR, domain tests, Rspack MF apps, blank-page fix (async bootstrap + `lazyCompilation: false`), Zephyr remotes (Accounts #95, Ads #93), shell #94, remote-only rebuild demo (`accounts-2`, Cedar River Energy).
- **In-progress**: none
- **Next step**: Use the shell URL for the assessment walkthrough. Push / PR only with an explicit go-ahead.
- **Blockers**: none
- **Branch**: harbor-workspace
- **Pending**: Push / PR (needs go-ahead).
- **Known gaps**: No eslint boundary plugin. No browser screenshot gate. Chat assistant excluded.
- **Cloud shell**: https://di-go-bolina-94-harbor-shell-agentic-boilerplate--f67ec29a0-ze.zephyrcloud.app/
