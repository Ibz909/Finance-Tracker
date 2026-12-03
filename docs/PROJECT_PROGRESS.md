# PencePlot: project progress

_Updated 3 Dec 2026 (revision 2: zero-cost requirement)._

## Current phase

**Phase 2: the API Worker foundation (local only).** Built, in review. Phase 1 was approved as complete by the owner on 3 Dec 2026.

## Completed

- Earlier work (before this project): Phases 1–4 of the original build and the full redesign (PRs #1–#38). The app is live at https://ibz909.github.io/PencePlot/.
- Phase 0 docs: PROJECT_AUDIT, ARCHITECTURE, DATA_FLOW, DEVELOPMENT_PLAN, RISK_REGISTER (including legal notes), this file.
- Revision 2 (zero-cost) applied to ARCHITECTURE, DATA_FLOW, DEVELOPMENT_PLAN, RISK_REGISTER and this file. The audit findings are preserved.
- **Phase 1 (PRs #40–#43, approved 3 Dec 2026):** shared finance engine, refunds, transfers and merchant (storage v5), JSON backup and restore, and a separate demo mode (storage v6). 881 tests.

## Key findings

- Client-only, local-first app. Data is integer pence. Zod-validated localStorage with migrations (schema v4 at audit; v6 after Phase 1). 805 tests in 69 files.
- Gaps:
  - no backend
  - calculations spread across seven modules
  - no transfers, refunds or accounts
  - no JSON backup
  - no CSP
- `npm audit`: 1 dev-only critical advisory (`cross-spawn` through ESLint).

## Decisions made

- Keep React 19, TypeScript, Tailwind, Vite, localStorage (IndexedDB deferred), and GitHub Pages.
- **Revision 2 (approved 2 Dec 2026): £0 operating cost; no paid or auto-billing services.**
  - Backend: Hono on Cloudflare Workers Free.
  - AI: Workers AI free allocation (10,000 neurons a day; fails rather than bills). The model is chosen by evaluation: gpt-oss-20b, Llama 4 Scout, Mistral Small 3.1, with gpt-oss-120b as fallback.
  - Storage: Workers KV with a TTL, for counters and pending events only.
  - Banking: self-built simulator first, Plaid Sandbox optional.
  - Cloud AI runs on server-side synthetic demo data only. AI on personal data is deferred.
  - A separate demo mode and storage key, so demo data never touches personal records.
- **Phase 1 model additions (owner, 2 Dec 2026):** transfers, refunds and a merchant field, through migration v5. Accounts and categorisation rules are deferred (rules to Phase 3, accounts to Phase 5 if needed).
- Withdrawn (revision 1): the Anthropic paid API, Render/Express, the monetary circuit breaker, and tools running in the browser on personal data.

## Phase 1 (complete)

- **1a, finance engine (merged):** `src/shared/finance` now holds every calculation (totals, trends, category spending, month comparison, budgets, allowance, goals, recurring schedule and payments, and an informational cash-flow forecast) as pure functions in whole pence. Category data was split from the icons into `src/shared/categories.ts`. Pages now call the engine. No figures changed: all existing tests pass unchanged, with 21 new edge-case and guard tests (826 in total).

- **1b, transfers, refunds and merchant (merged):**
  - Storage version 5 adds optional `kind` (refund, transfer) and `merchant` fields. Existing records need no change.
  - A new Transfer category.
  - The engine's single classifier now treats refunds as negative spending in the month they arrive, never below £0, and excludes transfers from income, spending, budgets and the forecast.
  - The form offers Expense / Income / Refund / Transfer (with a direction) and an optional merchant.
  - Lists show "Uniqlo · Refund · Shopping" or "Transfer out".
  - The Expenses filter includes refunds; transfers appear only under All. Search matches the merchant.
  - CSV gains optional Merchant and Kind columns, and older files still import.
  - 854 tests.
  - Known behaviour: a day or period containing only refunds shows £0.00 spending, not a positive figure.

- **1c, JSON backup and restore (merged):**
  - Settings → Your data gains "Download backup" and "Restore from backup".
  - A backup is one JSON file (format `penceplot-backup`, storage version, export time, app version) with all your own records. Demo data is never included.
  - Restoring runs the file through the same validation and migrations as loading, so older backups upgrade and damaged records are reported, not restored. Files over 10 MB are refused.
  - A preview shows the date and counts, then you choose:
    - **Add to my data** (the default): skips records you already have, by ID, identical transaction or budget category.
    - **Replace my data**: downloads a "before-restore" copy of your current data first, then replaces it. Loaded demo data stays.
  - Recurring payments that fell due are added after a restore.
  - The reset warning now points to the backup.
  - 878 tests.

- **1d, separate demo mode (merged):**
  - Demo data now lives in its own storage key, `finance-tracker:demo`, and the chosen mode in `finance-tracker:mode` (personal is the default). Switching mode loads the other data set; it never writes to the other key.
  - The first visit to demo mode generates about six months of fictional data. Changes made in the demo stay in the demo, and Settings → Demo mode can reset it.
  - The top-bar switch is now "Demo mode". In demo mode a banner on every page says the data is fictional and offers "Switch to my data". Focus returns to the switch (or the page) after switching.
  - In demo mode, backup, restore, import and reset are replaced by a note, so they only ever act on your own data.
  - Storage version 6 removes demo records left in personal data by the old switch (and deposits into removed demo goals). Records without the demo flag are kept.
  - The per-row "· Demo" tags are gone; the banner covers it.
  - The demo generator moved to `src/shared/demo`. The shared-code guard now also bans imports from feature folders.
  - 881 tests.

## Phase 2 progress

- **Worker foundation (built, in review):**
  - Approved packages (3 Dec 2026): `hono` 4.13.23, `@hono/zod-openapi` 1.6.3, `wrangler` 4.170.0 and `@cloudflare/workers-types` 5.20261201.1, all in the root package (one copy of Zod shared by the app and the Worker).
  - A Hono Worker in `server/`, run locally with `npm run worker:dev`. Routes: `GET /api/v1/health`, `GET /api/v1/demo/summary` (synthetic demo data through the shared engine), `GET /api/v1/openapi.json`.
  - Every request: a fresh request ID, one error envelope, validated config, strict security headers and `no-store`, CORS for the Pages site and localhost only (not access control), an 8 KB body limit, and 60 requests a minute per client.
  - Logs hold the method, path, status, duration and request ID only.
  - Rate limiting is behind an interface: in memory locally, Cloudflare's binding once it is confirmed free on the Free plan.
  - `npm run worker:build` bundles without an account (177 KB gzipped of the 3 MB Free limit). Wrangler telemetry is off in `wrangler.jsonc`. CI bundles it on every PR.
  - A boundary test keeps Hono and `server/` out of the browser app, and limits the Worker to shared code, models and utilities.
  - `npm audit`: 0 issues in shipped dependencies. Development-only: the existing `cross-spawn` advisory (ESLint), plus `ws` 8.21.0 pinned by Wrangler's local simulator (memory exhaustion via pong replies; local development only).

## Decisions pending

- Whether to override Wrangler's local `ws` version to a patched 8.x (development only).
- Confirm at deployment whether the Workers Rate Limiting binding is free on the Free plan (the docs don't say).

## Known issues

- See RISK_REGISTER: S1–S13, P1–P10, D1–D6.

## Tests completed

- Phase 0 is docs only, so no code tests ran. The baseline on main is `npm run check` passing, 805 tests.

## External configuration required (later phases, not yet requested)

- A free Cloudflare account on the Workers Free plan (Phase 2/3). **No payment method.** Check at signup whether one is asked for.
- Optional free Plaid account, Sandbox keys only (Phase 5).
- No API keys for AI: Workers AI uses a binding.

## Next recommended step

Phase 3 (after Phase 2 is approved): the AI provider interface with a mock, model evaluation on Workers AI, demo insights and natural-language entry, on synthetic data only.
