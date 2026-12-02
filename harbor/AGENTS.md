# Harbor

Harbor is a Module Federation workspace for the Valor / Zephyr assessment. The shell composes two remotes, Accounts and Ads.

## Where code goes

- `libs/domain` — rules that change the summary sentence. No React.
- `libs/ui` — shared table and sheet. No data.
- `apps/accounts` — account rows, the in-market count, and the Accounts page.
- `apps/ads` — campaign rows, the reach percent, and the Ads page.
- `apps/shell` — frame, hash routes, summary line, footer. It loads the remotes at runtime.

## Invariants

- A score of 70 or higher is in market. 69 is not.
- The summary reach is the reach of the highest-spend campaign. A tie keeps the earlier row.
- The shell does not own the rows. Changing a row means rebuilding that remote only.
- The UI does not use the DemandScience or Terminus name.

## Prove a change

From `harbor/`:

```bash
bash scripts/test-all.sh
```

That runs `tsc` and the domain tests.

## Deploy

Build the remotes before the shell. `npm run build` does that and wraps each config with `withZephyr()`. The first build opens a Zephyr login.
