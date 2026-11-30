# ADR-0001: Seed the agentic boilerplate blueprint from two production projects

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Two monorepos already run in production-track form with the same stack and the same agentic engineering workflow:

- `gestao-veiculos`: the hardened reference. It has a same-origin BFF proxy, nonce CSP, HttpOnly hashed sessions with double-submit CSRF, rate limits, a fail-fast production boot check, an AI assistant, and full CI and security workflows.
- `clinica-app`: the leaner second project. It adds 3-role RBAC with permission keys, slice-decomposed `Store` interfaces, relational SQL, a timezone-safe date helper, a DB-backed login lockout, a real-Postgres test runner, and a portable test gate.

Starting a third project from scratch would repeat the decisions both projects already made and would lose the known drift between them.

## Decision

Record the reusable parts of both projects in this repository, as a blueprint. The blueprint has three parts:

1. Architecture and technology docs (`README.md`, `01` to `08`).
2. A synthesis of what to adopt from each project, what to exclude, and what to fix before reuse (`08-boilerplate-bootstrap-blueprint.md`).
3. A bootstrap playbook for starting a new project from it.

The blueprint describes a target. The Golden Boilerplate code does not exist yet. It will be built in later changes, one pull request at a time.

## Consequences

- Facts about the two source projects were checked against their files at the time of seeding. Later changes to those projects can make parts of the blueprint stale. Update the blueprint in the same pull request as the change.
- The first product built on this blueprint still needs its own decisions, including the tenancy shape. Those are recorded in that product's repository, not here.
- Changes to this repository go through pull requests after `main` is protected.
