# 02 — Front-End Architecture & Same-Origin BFF

> This document specifies the Next.js 15 / React 19 / Tailwind CSS 4 frontend architecture, contrasting the hardened `gestao-veiculos` implementation against the earlier `clinica-app` version to define the Golden Boilerplate frontend.

---

## 1. Core Frontend Stack & Why Each Tool Exists

| Technology | Version | Role & Rationale |
| --- | --- | --- |
| **Next.js (App Router)** | `^15.5.29` | Provides file-system routing, SSR for public SEO pages (`/s/[slug]/*`), middleware for per-request CSP nonces, and a Node runtime BFF proxy (`app/api/[...path]/route.ts`). |
| **React / React DOM** | `^19.3.1` | Core UI runtime across both Server Components (thin route wrappers + SSR public pages) and Client Components (`features/*`). |
| **Tailwind CSS + `@tailwindcss/postcss`** | `^4.3.5` | CSS-first styling (`@import 'tailwindcss'`, `@custom-variant dark`) combined with semantic CSS custom properties for light/dark themes and white-label brand accents. |
| **Radix UI + shadcn (`new-york`)** | Multiple | Accessible, keyboard-navigable headless primitives owned in `apps/web/components/ui/` (`dialog`, `alert-dialog`, `accordion`, `popover`, `label`, `slot`). Chosen over MUI/Mantine in ADR-0015 to avoid bundle bloat and styling fights. |
| **`class-variance-authority` + `clsx` + `tailwind-merge`** | `0.7 / 2.1 / 3.7` | Type-safe component variants (`button-variants.ts`, `badge.tsx`) and deterministic class merging (`lib/utils.ts` `cn()`). |
| **Lucide React** | `^1.76.0` | Consistent, tree-shakable SVG icon set used across navigation shells and UI primitives. |
| **Sonner** | `^2.0.8` | Theme-aware toast notifications mounted once in `Providers.tsx` (`ThemedToaster`). |

### Optional Feature-Specific UI Libraries (Install Only When Needed)

From `gestao-veiculos` — keep out of the base boilerplate `package.json` until a feature requires them:

- **`@tanstack/react-table` (`^8.21.3`):** Powers reusable sortable/paginated `DataTable.tsx` (used in `CaixaPage`, `ChequesPage`).
- **`@tiptap/react` + `@tiptap/starter-kit` (`^3.35.1`) + `sanitize-html` (`^2.18.2`):** Rich text editing (`RichTextEditor.tsx`) paired with strict allowlist sanitization (`RichText.tsx`) before `dangerouslySetInnerHTML`.
- **`@dnd-kit/{core,sortable,utilities}`:** Accessible drag-and-drop reordering (e.g., vehicle photo galleries).
- **`embla-carousel-react` (`^8.6.0`):** Lightweight image carousel primitive (`ui/carousel.tsx`).
- **`cmdk` (`^1.1.1`):** Searchable command/combobox palette paired with Radix Popover (`wizard-fipe.tsx`).

> **Note on `<select>`:** In `gestao-veiculos`, `ui/select.tsx` intentionally wraps a styled native `<select>` rather than `@radix-ui/react-select` so Playwright E2E `selectOption()` works cleanly. Remove unused `@radix-ui/react-select` from root dependencies in the boilerplate.

---

## 2. Folder Architecture: Thin Routes, Feature Modules

Both `gestao-veiculos/apps/web` and `clinica-app/apps/web` follow the same structural discipline:

```text
apps/web/
  next.config.js          # Security headers, outputFileTracingRoot, webpack .js->.ts alias
  postcss.config.mjs      # @tailwindcss/postcss
  middleware.ts           # Per-request nonce CSP (Golden Boilerplate — from GV)
  components.json         # shadcn new-york config (Golden Boilerplate — from GV)
  vitest.config.ts        # Node-env unit + security tests (Golden Boilerplate — from GV)
  vercel.json             # Monorepo build command (Root Directory = apps/web)
  app/
    layout.tsx            # Root layout, fonts, nonce-protected theme-boot script, Providers
    globals.css           # Tailwind v4 + CSS design tokens + light/dark variables
    page.tsx              # Public login / landing (AuthForm)
    api/[...path]/route.ts# Same-origin BFF proxy to Fastify API
    (app)/                # Authenticated route group
      layout.tsx          # RequireAuth -> AppShell -> BillingGate (optional)
      dashboard/page.tsx  # Thin wrapper (<10 lines) rendering <DashboardPage />
      <feature>/page.tsx  # Thin wrapper rendering features/<feature>/<Feature>Page
    s/[slug]/             # Optional SSR public tenant storefront (generateMetadata + no-store)
  features/
    <feature>/            # Screen components, hooks, *-api.ts, *-model.ts (pure testable logic)
  components/
    ui/                   # Owned shadcn/Radix primitives
    AppShell.tsx          # Navigation shell (supports permission-filtered nav from CA)
    AuthForm.tsx          # Login / signup forms
    RequireAuth.tsx       # Client session guard
    Providers.tsx         # SessionProvider + ThemeProvider + ThemedToaster
    DataTable.tsx         # Optional TanStack Table wrapper
  lib/
    api.ts                # Same-origin fetch client, CSRF header injection, 401/402 hooks
    api-error.ts          # Safe JSON parsing + localized error code map
    session.tsx           # In-memory SessionProvider bootstrapped via GET /api/me
    theme-mode.tsx        # Light/dark toggle persisted in localStorage
    types.ts              # Shared SessionView types
    utils.ts              # cn() helper
```

### Critical Monorepo Next.js Config (`next.config.js`)

Both repos require three Next.js settings for Nx + ESM compatibility:

1. `outputFileTracingRoot: path.join(__dirname, '../..')` — ensures standalone/Vercel builds trace shared files in `libs/*`.
2. `webpack.resolve.extensionAlias = { '.js': ['.ts', '.tsx', '.js'] }` — allows TypeScript files in `libs/*` to use NodeNext `.js` import specifiers cleanly inside Next.js bundling.
3. `allowedDevOrigins` — permits local network dev testing.

---

## 3. Same-Origin BFF Proxy Pattern (Adopt from `gestao-veiculos`)

The single biggest architectural divergence between the two projects is transport security:

- **`clinica-app` (Early Pattern — Do NOT Copy):** Calls `NEXT_PUBLIC_API_URL` directly from the browser, stores `sessionId` in `localStorage['clinica.session']`, sends `x-session-id` via CORS, and fetches private images into `URL.createObjectURL` because `<img>` cannot attach custom headers. `.specs/STATE.md` explicitly tracks replacing this (`P2 sessao-cookie`).
- **`gestao-veiculos` (Golden Boilerplate Pattern):** The browser **only** talks to `/api/*` on the Next.js origin (`credentials: 'same-origin'`). Next.js proxies requests to Fastify via `app/api/[...path]/route.ts` (`runtime = 'nodejs'`, `dynamic = 'force-dynamic'`).

### BFF Request & Security Flow

```mermaid
sequenceDiagram
  participant Browser as Browser (Next.js App)
  participant Proxy as Next.js BFF (/api/[...path])
  participant API as Fastify 5 API

  Browser->>Proxy: POST /api/lojas/:lojaId/... (Cookie: gv_session, gv_csrf + Header: x-csrf-token)
  Note over Proxy: 1. Validate root in ALLOWED_ROOTS<br/>2. Reject empty, ".", "..", slashes, NUL<br/>3. Verify Origin/Referer == forwarded host<br/>4. Whitelist headers only
  Proxy->>API: Forward arrayBuffer body + whitelisted headers (redirect: manual)
  API-->>Proxy: 200 JSON + Set-Cookie (HttpOnly gv_session + gv_csrf)
  Note over Proxy: 5. Filter response headers<br/>6. Rewrite Set-Cookie (strip Domain=; strip Secure on HTTP)
  Proxy-->>Browser: Stream upstream.body (or null for 204/205/304)
```

### Proxy Hardening Rules (`apps/web/app/api/[...path]/route.ts`)

1. **Root Allowlist (`ALLOWED_ROOTS`):** Only explicitly registered top-level API prefixes (in `gestao-veiculos`: `health`, `auth`, `me`, `marcas`, `lojas`, `public`) are proxied; anything else returns `404 not_found`.
2. **Path Traversal Protection:** Every path segment is checked against empty strings, `.`, `..`, backslashes, and NUL bytes, encoded via `encodeURIComponent`, and verified so `target.origin === base.origin`.
3. **Edge Origin Verification:** For unsafe methods (`POST`, `PUT`, `PATCH`, `DELETE`), the proxy compares `Origin` (or `Referer`) against the reconstructed `x-forwarded-proto` + `x-forwarded-host` origin. Mismatches or `Origin: null` fail immediately with `403 csrf_failed`.
4. **Header Whitelisting:** Only `accept`, `content-type`, `cookie`, `x-csrf-token`, `x-requested-with`, `origin`, `referer` are forwarded upstream; only `content-type`, `cache-control`, `x-content-type-options` (plus rewritten `Set-Cookie`) return to the browser.
5. **Byte-Exact Body Forwarding:** Request bodies are forwarded via `await req.arrayBuffer()` so both JSON and binary uploads pass unmodified; `204/205/304` return `null` bodies.
6. **Client API Wrapper (`lib/api.ts`):**
   - Uses `SERVER_API_URL` on SSR and `/api` in the browser.
   - Reads the readable `gv_csrf` cookie and attaches `x-csrf-token` on unsafe methods, plus `x-requested-with: fetch`.
   - Registers global `401` (clear in-memory session) and `402` (emit billing-gate event) hooks.
   - Maps snake_case API error codes to localized UI copy via `lib/api-error.ts`.

---

## 4. Security Headers & Per-Request Nonce CSP

Adopted directly from `gestao-veiculos`:

### Static Headers (`apps/web/next.config.js` on `/:path*`)

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: microphone=(self), camera=(), geolocation=()` *(tighten `microphone=()` if voice dictation is not enabled)*
- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Resource-Policy: same-origin`
- `Strict-Transport-Security: max-age=63072000; includeSubDomains` *(production only)*

### Dynamic Nonce CSP (`apps/web/middleware.ts`)

- Generates a unique base64 nonce (`crypto.randomUUID()`) per request and passes it via `x-nonce` header to `app/layout.tsx` (which binds it to the inline theme-boot `<script>`).
- Directives:
  - `script-src 'self' 'nonce-<nonce>' 'strict-dynamic'` *(adds `'unsafe-eval'` only in dev)*
  - `style-src 'self' 'unsafe-inline'`
  - `img-src 'self' data: blob:`
  - `media-src 'self' blob:`
  - `connect-src 'self'` *(adds `ws:`/`wss:` only in dev)*
  - `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`
  - `upgrade-insecure-requests` *(production only)*
- Matcher excludes `/api/`, `_next/static`, `_next/image`, `favicon.ico`.

---

## 5. Styling, Theming, and Permission-Driven Navigation

### Combining the Best of Both Repos

- **From `gestao-veiculos`:**
  - Tailwind v4 `@import 'tailwindcss'` + `@custom-variant dark` + semantic CSS tokens (`--ink`, `--paper`, `--accent`, status tokens).
  - Light default with dark toggle (`localStorage` key + nonce-protected inline boot script in `layout.tsx` to eliminate theme flash).
  - Optional white-label brand accent override in `AppShell` driven by `session.branding`.
- **From `clinica-app`:**
  - Permission-driven sidebar in `AppShell.tsx`: fetches `/me/permissoes` directly from the Fastify API (no `/api` proxy in `clinica-app`) and filters navigation items via per-link `permite(p)` predicates so users never see dead/unauthorized links.
  - Pure `*-model.ts` helpers per feature (e.g., `caixa-model.ts`, `comandas-model.ts`) keeping UI state transitions testable without a DOM.

### Frontend Debt in `clinica-app` to Exclude from the Boilerplate

1. **Unused UI dependencies:** `clinica-app/package.json` copied `sonner`, `class-variance-authority`, `clsx`, `tailwind-merge`, and `@radix-ui/react-slot` from `gestao-veiculos` without importing them. The boilerplate should wire a minimal `components/ui/` + `<Toaster />` from day one so every dependency is active.
2. **Direct CORS + `localStorage` sessions:** Replace immediately with the same-origin BFF proxy + `HttpOnly` cookie session from `gestao-veiculos`.
3. **Browser-side business filtering:** `gestao-veiculos/apps/web/lib/list-query.ts` performs filtering/pagination in the browser. For new projects, follow `clinica-app`'s rule (`AGENTS.md`): **filtering, sorting, searching, and counting rules live in `libs/domain` or the API**, while pure UI reducers (`chat-thread.ts`, `*-model.ts`) stay unit-tested under `apps/web`.

---

## 6. Frontend Unit & Security Testing (`apps/web/vitest.config.ts`)

`clinica-app` has no web test runner. The Golden Boilerplate adopts `gestao-veiculos`'s lightweight Node-environment Vitest setup (`environment: 'node'`, automatic JSX, no slow jsdom):

- **Pure UI logic tests:** Form models, reducers (`chat-thread.test.ts`), error mappers (`api-error.test.ts`), link allowlists (`assistant-links.test.ts`), date/currency formatters.
- **Automated Web Security Regression Suite (`lib/security-web.test.tsx`):**
  - Verifies `RichText` XSS sanitization via `renderToStaticMarkup` (strips `<script>`, `onclick`, `<iframe>`, `javascript:`).
  - Verifies `middleware.ts` generates unique nonces, sets `strict-dynamic` / `frame-ancestors 'none'`, and omits `unsafe-eval` in production.
  - Verifies `next.config.js` security headers and HSTS in production.
  - Verifies BFF proxy rejects unlisted roots (`404`), path traversal (`..` -> `404`), cross-origin POST (`403 csrf_failed`), strips `Domain=` from `Set-Cookie`, and handles `204` empty bodies.
