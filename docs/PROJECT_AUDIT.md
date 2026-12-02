# PencePlot: existing application audit (Phase 0)

Audit date: 2 December 2026. Commit audited: `53124b3` (main). No application code was changed.

## 1. Summary

PencePlot is a client-only React single-page app. Every record lives in the browser's `localStorage`, there is no server, and the site is published to GitHub Pages. The codebase is in good shape for the next stage:

- Money is integer pence.
- Every stored record is validated with Zod.
- Storage goes through a `DataRepository` interface with versioned migrations.
- There are 805 automated tests in 69 files, including axe accessibility checks.

The main gaps for the AI and integrations project:

1. There is no backend at all. Every AI or banking feature needs one.
2. Financial calculations are correct but spread across seven feature folders, with three overlapping "totals" helpers.
3. The data model has only `income` and `expense`: no transfers, refunds, accounts or merchants.
4. Data export covers transactions only. Budgets, recurring items and savings goals can't be backed up or restored.
5. There's no Content Security Policy. This matters more once AI-generated text is rendered.

## 2. Folder structure

```
src/
  app/            routes, router, error page, stale-chunk reload guard
  components/     charts/, layout/ (shell, top bar, nav, demo switch), ui/ (shared controls)
  constants/      categories, navigation/brand, storage keys, money limits
  context/        AppData provider + reducers, theme, toasts, reporting month, dialogs
  features/       analytics, budgets, dashboard (Overview), demo, importExport,
                  recurring, savings, settings, transactions
  hooks/          typed action hooks per feature (useTransactionActions, ...)
  models/         Zod schemas + types: transaction, budget, recurring, savings, settings, appData
  services/       csv/ (parse, write), storage/ (repository, envelope, decode, migrations), theme
  styles/         Tailwind v4 tokens (index.css)
  test/           fixtures, renderRoute, axe helper, contrast helper
  utils/          dates, money, format
docs/screenshots/ README images
.github/workflows ci.yml (check), deploy.yml (GitHub Pages)
```

## 3. Dependencies (package.json)

| Runtime                               | Version        | Purpose                                     |
| ------------------------------------- | -------------- | ------------------------------------------- |
| react, react-dom                      | ^19.3.1        | UI                                          |
| react-router                          | ^8.5.2         | routing (data router, lazy routes)          |
| recharts                              | ^3.11.0        | charts (lazy-loaded)                        |
| zod                                   | ^4.6.7         | schema validation for stored data and forms |
| react-hook-form + @hookform/resolvers | ^7.92 / ^7.0.8 | forms                                       |
| date-fns                              | ^4.4.0         | calendar maths                              |
| lucide-react                          | ^1.78.0        | icons                                       |
| @fontsource-variable/geist            | ^5.3.0         | self-hosted font                            |

Development: Vite 8, TypeScript ~6.0.3 (pinned), Tailwind 4, Vitest 5, Testing Library, jsdom, axe-core 4.14.1, ESLint 10 with typescript-eslint and the React hooks/compiler rules, Prettier.

**Dependency audit (`npm audit`, 2 Dec 2026):**

- 1 critical advisory: `cross-spawn` 7.0.6, [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m), command injection on Windows when spawning batch files.
  - It comes in only through `eslint` (a development tool), is not in the shipped bundle, and needs Windows plus attacker-controlled arguments.
  - A fix is available. Updating ESLint is recommended (low risk); I have not applied it, as instructed.
- `npm outdated` shows only patch/minor updates, plus TypeScript 7 (a major version; the 6.x pin is deliberate).

## 4. Pages and components

The app has seven routes, all lazy-loaded:

- **Overview:** summary, monthly budget, recent activity, savings, cash flow chart.
- **Transactions:** month tabs, summary, filters in the URL, day-grouped list, CSV export.
- **Recurring:** summary, calendar, upcoming payments, schedules list.
- **Budgets:** overall budget and per-category budgets with a daily allowance.
- **Analytics:** range selector, totals, charts, category ranking.
- **Savings Goals:** goal rows, deposits and withdrawals, history.
- **Settings:** theme, data summary, export/import, demo data, reset, About.

Shared UI pieces worth reusing for AI features:

- `RowMenu`, `SegmentedControl` and `MonthTabs`
- `HeroFigure` and `Metric` / `MetricList`
- `MonthCalendar`, `Dialog`, `ConfirmDialog`, `EmptyState` and `FormField` / `formControl`
- the toast system

## 5. State management

There's no external store. `AppDataProvider` holds `AppData` in a reducer (`context/appDataReducer.ts` plus the recurring and savings reducers). Writes go through typed action hooks, which validate first via "command" builders (`*Commands.ts`) that return `{ ok, value } | { ok: false, fieldErrors }`.

The reducer saves to the repository inside dispatch. On load, recurring "catch-up" adds any payments that fell due. Other state:

- the theme (its own provider and key)
- toasts
- a shared reporting month (in memory only)
- transaction filters (held in the URL)

## 6. Financial data models (`src/models`)

| Model                          | Key fields                                                                                                                                                             | Notes                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Transaction                    | id, type `income`/`expense`, amountPence (int > 0, ≤ max), categoryId, description ≤ max, date `YYYY-MM-DD`, notes?, createdAt/updatedAt, recurringScheduleId?, isDemo | Category type must match transaction type |
| Category                       | fixed list in `constants/categories.ts` (id, label, type, icon, colour)                                                                                                | Not user-editable                         |
| Budget                         | overall or per-category monthly limit in pence                                                                                                                         | Schema v2                                 |
| RecurringSchedule              | type, amount, category, description, frequency (weekly, fortnightly, monthly, yearly), startDate, endDate?, nextDueDate (null = ended), paused                         | Schema v3                                 |
| SavingsGoal / GoalContribution | target, optional date; deposit/withdrawal entries                                                                                                                      | Schema v4; balance is always derived      |
| Settings                       | `currency: 'GBP'` only                                                                                                                                                 | Theme is stored separately                |

Missing for this project: **accounts**, **transfers**, **refunds** (today they would have to be entered as income), **merchant** as a field separate from description, **user categorisation rules**, **import records**, **external connections**, and **AI preferences**.

## 7. Persistence

- `localStorage` key `finance-tracker:data` holds a versioned envelope (`CURRENT_SCHEMA_VERSION = 4`), and `finance-tracker:theme` holds the theme.
- Loading decodes each record with Zod. Invalid records are skipped, not fatal. The original is copied to `finance-tracker:data-backup:<timestamp>` before cleaned data is written (`LoadResult.status = 'recovered'`).
- If storage is unavailable, the app runs from memory and shows a notice.
- Migrations v1 to v4 are tested.
- `DataRepository` is **synchronous** (`load()`, `save()`). Moving to IndexedDB or a network store means changing it to async (see the architecture doc).
- Data is **not encrypted**. `localStorage` is readable by any script running on the origin and by anyone using the device.

## 8. Financial calculation logic

All amounts are integer pence and all dates are local calendar strings. Tests run in Europe/London. The logic exists and is tested, but it is spread across seven modules:

| Concern                                                                  | Location                                                        |
| ------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Month totals, savings rate, recent list                                  | `features/dashboard/summary.ts`                                 |
| Totals of a list, day grouping, period summary                           | `features/transactions/transactionSelectors.ts`                 |
| Monthly totals, category breakdown, trend, range summary, text summaries | `features/analytics/analytics.ts`                               |
| Budget spend, status, progress                                           | `features/budgets/budgetProgress.ts`                            |
| Days left, daily allowance (rounds down)                                 | `features/budgets/allowance.ts`                                 |
| Goal saved, remaining, monthly amount needed (rounds up)                 | `features/savings/goalProgress.ts`                              |
| Recurring dates, catch-up, month projection, upcoming                    | `features/recurring/schedule.ts`, `catchUp.ts`, `projection.ts` |

There's some overlap: `totalsOf`, `summarise`, `summariseMonth` and `monthlyTotals` all add income and expenses in slightly different shapes. That's harmless today, but AI tools need one authoritative engine (Phase 1.2).

## 9. Import and export

- **CSV export:** all transactions from Settings, or the filtered list from Transactions. It writes a UTF-8 BOM and CRLF line endings, and guards against spreadsheet formula injection (cells starting with `= + - @ tab CR` are prefixed; see `transactionCsv.ts`).
- **CSV import:**
  - a 1 MB limit
  - required columns
  - a per-row validation report
  - duplicate detection (by date, type, amount, category and description)
  - a preview and explicit confirmation
  - the formula prefix reversed on import
  - It expects PencePlot's own column layout. There is no column mapping for real bank statements.
- **No JSON backup or restore.** Budgets, recurring items, savings goals and contributions can't be exported. This is the biggest data-portability gap.

## 10. Existing security controls

- No secrets, API keys or `.env` files are tracked. `.gitignore` excludes `.env*` but allows `.env.example`.
- The only `import.meta.env` uses are `BASE_URL`.
- There is no `dangerouslySetInnerHTML`, `innerHTML` or `eval` in `src`. React escapes all rendered text.
- Every stored and imported record is validated against a schema. Amounts and description lengths are bounded.
- Hosting and change control:
  - GitHub Pages serves the site over HTTPS.
  - The repository is public.
  - A ruleset protects `main`, and pull requests are collaborator-only.
  - Actions from forks require approval.
- **Gaps:**
  - No Content Security Policy. GitHub Pages can't set headers, so it would have to be a `<meta>` CSP.
  - Workflow actions are pinned by version tag, not by commit SHA.
  - No Dependabot or secret scanning is configured yet (suggested earlier, not decided).

## 11. Deployment

- `ci.yml` runs `npm run check` (typecheck, lint, format, tests, build) on pushes and pull requests.
- `deploy.yml` runs after CI succeeds on `main`. It builds with `BASE_PATH=/<repo>/` and copies `index.html` to `404.html` so deep links work.
- The live site is https://ibz909.github.io/PencePlot/.
- GitHub Pages is static only and **cannot run backend code**.

## 12. Testing

- 69 test files and 805 tests (Vitest + Testing Library + jsdom, TZ Europe/London, fixed "today").
- Coverage includes unit tests for schemas, money/dates, calculations, migrations, decode and CSV, plus route-level journey tests.
- Accessibility: axe runs on every page with demo data. A theme contrast test reads the CSS tokens.
- **Not covered:**
  - end-to-end tests in a real browser (no Playwright)
  - coverage measurement
  - visual regression

## 13. Accessibility and responsive design

- Targets WCAG 2.2 AA, with semantic landmarks and one `h1` per page.
- Accessible names on all controls. Charts have text summaries and data tables.
- Keyboard-operable menus, a month grid and segmented controls.
- 44px touch targets on phones and `prefers-reduced-motion` support.
- Layouts checked from 320px to 1440px in light and dark themes.

## 14. Findings

**Architectural weaknesses**

1. There is no server boundary, so there's nowhere to keep secrets or enforce limits.
2. The repository interface is synchronous.
3. Calculation logic is spread across features (above).
4. The model has no accounts, transfers or refunds, so "income" and "expenses" can be inflated by money moving between your own accounts.
5. Categories are a fixed list, and there are no user rules.

**Potential security issues**

1. No CSP. Once model output is displayed, CSP is a useful second line of defence (React escaping is the first).
2. Data in `localStorage` is plaintext and readable by any script on the origin, including a compromised dependency or a malicious browser extension, and by anyone using the same browser profile.
3. Tag-pinned GitHub Actions are a supply-chain risk.
4. The dev-only `cross-spawn` advisory.

**Privacy concerns**

1. The README and Settings promise "your data never leaves this browser". Any cloud AI or banking feature breaks that promise unless it's opt-in, disclosed, and the wording is updated.
2. The public demo must keep using fictional data only.

**Duplication or unnecessary complexity:** the overlapping totals helpers only. Otherwise the code is lean.

**Problems introducing a backend**

1. The frontend and backend must deploy separately.
2. CORS must allow the Pages origin.
3. There are no user accounts, so a public demo needs another way to stop abuse.
4. Shared types and schemas need a home that both sides can import.

**Problems introducing AI**

1. Cost runaway on a public site.
2. Prompt injection through transaction descriptions and imported CSVs.
3. Hallucinated figures.
4. The local-first design means the server can't read the data, so tools must run in the browser.

**Reusable today**

- `DataRepository` and migrations
- the Zod models and `transactionEntrySchema`, which already validates both one-off and recurring entries and is ideal for checking AI-parsed transactions
- the money and date utilities
- the import plan, with its preview, duplicate and problem rows
- the CSV formula guard
- the recurring projection and upcoming payments
- budget and goal progress, and the analytics breakdown and text summaries
- the demo-data generator (a ready synthetic dataset for AI evaluation)
- the test helpers (`renderRoute`, fixtures, axe)

**Sensitive information in source or build configuration:** none found. The only build-time value is `BASE_PATH`.
