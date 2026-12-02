# Harbor Workspace Specification

**Approved**: 2026-11-30 - user: "Build this following our guides, skills, TLC skills, and our harnessing"

The screens and the two-page split were fixed earlier the same day: user selected "Accounts and Ads — who to sell to, and how the ads performed".

## Problem Statement

A reviewer has a few minutes to see that two product areas can ship on their own and still read as one workspace. Harbor is that workspace: a list of target accounts and a list of ad campaigns, composed by a shell that is not rebuilt when only one list changes.

## Goals

- [x] A reviewer can open Harbor and see the account list and the ad list as two pages of one site.
- [x] The summary line is computed from the account scores and the campaign with the highest spend.
- [x] Each page carries its own build id, so a remote-only rebuild is visible in the footer.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Login, roles, and a BFF | The assessment grades a Zephyr Cloud deploy of a host and remotes. The locked plan left auth and a BFF out. |
| Live DemandScience or Terminus data | The rows are invented. The UI does not use those names. |
| Chat assistant | The locked plan kept it out of this version. |
| Postgres, Fastify, and the Next.js golden boilerplate | Zephyr's Module Federation path is Rspack. See ADR-0001. |
| Editing rows in the browser | The demo change is a new row in the Accounts remote, then a rebuild of that remote only. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Score cut for "in market" | A score of 70 or higher counts. The scale is 0 to 100. | The locked plan required a 0–100 score and a count of accounts in market. 70 is the cut so the boundary is testable. | y - user delegated the build |
| Which reach percent the summary uses | The campaign with the highest spend. A tie keeps the earlier campaign. | The locked example was 64% reached. One number needs one rule. | y - user delegated the build |
| Routes | Hash routes `#/accounts` and `#/ads`. No hash shows Accounts. | Zephyr serves static files. Hash routes do not need a server rewrite. | y - user delegated the build |
| Window widths | Usable at 1280 and at 390. A wide table scrolls sideways; the title and the summary stay in view. | No visual capture was attached. | y - user delegated the build |
| Empty lists | The page shows "No accounts yet." or "No campaigns yet." The summary uses 0. | A list with no rows must still render. | y - user delegated the build |
| Remote failed to load | That page shows "Accounts is unavailable." or "Ads is unavailable." The other page still opens. The summary shows "Summary unavailable." | A missing remote is the failure a reviewer can hit before the first Zephyr deploy. | y - user delegated the build |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Read the workspace ⭐ MVP

**User Story**: As a reviewer, I want one site with an account list and an ad list so that I can see two product areas composed together.

**Why P1**: Without both pages and the summary, the deploy has nothing to prove.

**Acceptance Criteria**:

1. WHEN a reviewer opens Harbor with no hash THEN the system SHALL show the Accounts page.
2. WHEN a reviewer chooses Ads THEN the system SHALL show the Ads page.
3. WHEN a reviewer chooses Accounts THEN the system SHALL show the Accounts page.
4. WHEN the Accounts page has rows THEN the system SHALL show each account's name, industry, employee count, intent topic, and score, in list order.
5. WHEN the Ads page has rows THEN the system SHALL show each campaign's name, channel, spend in US dollars with no cents, reach percent, and meetings, in list order.
6. WHILE both summary modules have loaded the system SHALL show the summary from the in-market count and the reach of the highest-spend campaign, in the form "3 accounts in market · 64% reached" when those are the numbers.
7. The system SHALL treat a score of 70 as in market and a score of 69 as not in market.
8. WHILE the summary modules are still loading the system SHALL show "Loading summary…".
9. The system SHALL show a footer with the Accounts build id and the Ads build id exposed by those remotes.

**Independent Test**: Open the shell URL, read the account rows and the summary, then open Ads and read the three campaigns.

---

### P2: Survive a missing remote

**User Story**: As a reviewer, I want the other page to keep working when one remote fails so that a deploy mistake does not blank the site.

**Why P2**: The first Zephyr build is easy to get wrong on one app.

**Acceptance Criteria**:

1. IF the Accounts remote fails to load THEN the system SHALL show "Accounts is unavailable." on the Accounts page and SHALL still open the Ads page.
2. IF the Ads remote fails to load THEN the system SHALL show "Ads is unavailable." on the Ads page and SHALL still open the Accounts page.
3. IF either summary module fails to load THEN the system SHALL show "Summary unavailable."

**Independent Test**: Point one remote URL at a closed port and load the shell.

---

## Edge Cases

- IF the account list is empty THEN the system SHALL show "No accounts yet." and the in-market count SHALL be 0.
- IF the campaign list is empty THEN the system SHALL show "No campaigns yet." and the reach percent SHALL be 0.
- WHEN two campaigns share the highest spend THEN the system SHALL use the reach percent of the earlier campaign.
- WHEN the in-market count is 1 THEN the system SHALL show "1 account in market".

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| HARBOR-01 | P1: Read the workspace | Execute | Done |
| HARBOR-02 | P1: Read the workspace | Execute | Done |
| HARBOR-03 | P1: Read the workspace | Execute | Done |
| HARBOR-04 | P1: Read the workspace | Execute | Done |
| HARBOR-05 | P1: Read the workspace | Execute | Done |
| HARBOR-06 | P1: Read the workspace | Execute | Done |
| HARBOR-07 | P1: Read the workspace | Execute | Done |
| HARBOR-08 | P2: Survive a missing remote | Execute | Done |

**Coverage:** 8 total, 8 mapped to the domain tests and the shell behavior, 0 unmapped.

---

## Sources

- Locked plan in this conversation: Harbor, invented rows, Accounts and Ads, summary line, version footer, remote-only rebuild.
- https://demandscience.com/solutions/ — solutions can be packaged or used on their own. Non-binding context for the split.
- https://demandscience.com/solutions/data/ — account list, intent, a 0–100 score. Non-binding.
- https://demandscience.com/solutions/advertising/ — account-level ad reporting. Non-binding.
- https://valor-software.com/projects/terminus — Valor split the account-list module from the ad-reporting module. Non-binding.
- https://docs.zephyr-cloud.io/tutorials/create-mf-app — Rspack, React, TypeScript, `withZephyr()`.

## Success Criteria

- [x] `npm test` in `harbor/` passes the domain rules for the score cut, the reach pick, and the summary sentence.
- [x] The shell loads both remotes from their own dev servers.
- [x] A production build wraps each app with `withZephyr()` and builds the remotes before the shell.

## Cloud evidence

- Shell #94: https://di-go-bolina-94-harbor-shell-agentic-boilerplate--f67ec29a0-ze.zephyrcloud.app/
- Ads #93 and Accounts #95 resolved by the shell through `zephyr:dependencies`.
- Remote-only rebuild: Accounts redeployed with `HARBOR_BUILD_ID=accounts-2`; shell #94 was not rebuilt. Live summary `4 accounts in market · 64% reached`, footer `Accounts accounts-2 · Ads local`.
