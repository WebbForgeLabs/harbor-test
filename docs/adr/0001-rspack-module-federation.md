# ADR-0001: Rspack Module Federation for Harbor

- **Date**: 2026-11-30
- **Status**: Accepted
- **Deciders**: Diego Bolina, with the assessment constraint and the locked Harbor plan
- **Tags**: architecture, module-federation, zephyr

## Context and Problem Statement

The golden boilerplate specifies Next.js 15, a Fastify API, and Postgres. The Valor assessment asks for an application deployed with Zephyr and Module Federation on Zephyr's default Cloud. Harbor also has to show two pages, Accounts and Ads, that can be published separately.

## Decision Drivers

- The assessment's deploy path is Zephyr Cloud plus Module Federation.
- Zephyr's current guide for that path uses Rspack, React, and TypeScript, and wraps the bundler config with `withZephyr()`.
- Rules that change the summary sentence must sit in a layer tests can reach.
- The full SaaS boilerplate would spend the 2–3 day window on auth, a BFF, and a database the assessment does not grade.

## Considered Options

- Next.js golden boilerplate, with Module Federation added later
- Rspack host and two remotes, Zephyr on each production build, domain rules in a plain TypeScript library
- One SPA that only declares a Module Federation plugin and never loads a remote

## Decision Outcome

Chosen option: **Rspack host and two remotes**, because that is the deploy the assessment asks to see, and the domain library still keeps the summary rules under test.

### Positive Consequences

- `accounts` and `ads` build and publish without rebuilding `shell`.
- `withZephyr()` rewrites remote URLs to the Cloud deploys.
- The in-market count and the reach pick are pure functions with unit tests.

### Negative Consequences

- Harbor does not inherit the boilerplate's CSP, cookie session, or Fastify API.
- There is no Nx boundary lint. The boundary is the package layout and the remote exposes.
- The first production build needs an interactive Zephyr login.

## Pros and Cons of the Options

### Rspack host and two remotes

- Good: matches the Zephyr Module Federation guide.
- Good: a remote-only rebuild is a visible demo.
- Bad: leaves the golden boilerplate's security stack unused.

### Next.js golden boilerplate

- Good: matches `02-frontend-architecture.md` and `08-boilerplate-bootstrap-blueprint.md`.
- Bad: the assessment never asks for it, and Next.js is not the documented Zephyr remote host.

### Single SPA with a federation plugin

- Good: smallest scaffold.
- Bad: the reviewer never sees a remote load at runtime.

## Confirmation

The build instruction on 2026-11-30 was to follow the guides and the harness while building the locked Harbor plan. This ADR is the recorded departure from the Next.js stack. The guides that still apply are the spec file, this ADR, the domain tests, and `.tlc/harness/config.json` pointing grind at `harbor/scripts/test-all.sh`.
