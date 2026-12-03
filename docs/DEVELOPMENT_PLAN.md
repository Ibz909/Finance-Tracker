# PencePlot: development plan

_Revision 2 (2 Dec 2026). The target operating cost is £0, and no paid or auto-billing service is allowed. Revision 1 recommended the paid Anthropic API; that is withdrawn (see the "Revision 1 decisions withdrawn" section near the end)._

Each phase is planned, approved, built on its own branch, verified, reviewed and merged before the next one starts.

## 1. Technology additions

| Addition                               | Verdict                      | Cost and notes                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hono on **Cloudflare Workers Free**    | **Yes (Phase 2)**            | £0. 100,000 requests a day, then rejected with error 1027 (not billed). 10 ms CPU per request, and network waits such as AI calls don't count. 128 MB memory. [Pricing](https://developers.cloudflare.com/workers/platform/pricing/), [limits](https://developers.cloudflare.com/workers/platform/limits/). Whether the free signup needs a card: **not stated in the docs; check at signup** and don't add one. |
| **Workers AI** (binding)               | **Yes (Phase 3)**            | £0. 10,000 neurons a day on the Free plan, resetting at 00:00 UTC. "Further operations will fail with an error" once used, and there is no overage on Free. [Pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/). Text generation is limited to 300 requests a minute.                                                                                                                      |
| Workers KV                             | **Yes, minimal (Phase 3/5)** | £0. 100,000 reads and 1,000 writes a day, failing with an error beyond that. 1 GB. Native TTL. [KV pricing](https://developers.cloudflare.com/kv/platform/pricing/).                                                                                                                                                                                                                                             |
| D1                                     | Not needed                   | Free tier exists (5M reads and 100k writes a day). Kept in reserve if KV write limits bite.                                                                                                                                                                                                                                                                                                                      |
| Plaid Sandbox                          | **Optional (Phase 5)**       | Sandbox is "free and fully-featured" with unlimited test Items; the UK Free plan has "Unlimited API calls in sandbox". [Sandbox](https://plaid.com/docs/sandbox/), [UK pricing](https://plaid.com/en-gb/pricing/). UK Transactions support in Sandbox isn't confirmed.                                                                                                                                           |
| Zod, Vitest                            | Already used                 | £0                                                                                                                                                                                                                                                                                                                                                                                                               |
| Playwright                             | Yes (Phase 8)                | £0, development only, runs in CI on GitHub's free minutes for public repositories                                                                                                                                                                                                                                                                                                                                |
| OpenAPI                                | Yes (Phase 2)                | Generated from the Zod schemas (`@hono/zod-openapi`)                                                                                                                                                                                                                                                                                                                                                             |
| IndexedDB, encrypted backups, accounts | Deferred                     | Not needed for a portfolio demo                                                                                                                                                                                                                                                                                                                                                                                  |

**If a free tier changes:**

- The frontend and all local tracking keep working, because they don't depend on the backend.
- AI routes return `AI_UNAVAILABLE`, and the UI shows labelled deterministic summaries.
- The banking demo falls back to the self-built simulator.
- No paid plan is ever enabled automatically. Changing that would need your explicit approval.

## 2. Phases (revised)

| Phase | Scope                                                                                                                                                                                                                                    | Change from revision 1                          |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 1     | Finance engine consolidation and edge-case tests; model additions (decision pending); JSON backup and restore; **separate demo mode and storage key**; move the demo generator and engine into `src/shared` so the Worker can reuse them | Adds the demo-mode separation and shared code   |
| 2     | One Hono Worker: health, validated config, request ids, error envelope, security headers, CORS for the Pages origin, body limits, rate limits, OpenAPI, local `wrangler dev`                                                             | Workers instead of Node hosting; no auth tokens |
| 3     | Workers AI provider + mock; model evaluation (section 3); demo insights; natural-language entry (always confirmed by the user); categorisation (local rules first)                                                                       | Free provider; demo data only                   |
| 4     | Assistant with read-only tools on the server's synthetic dataset; grounding rules; advice boundary; prompt-injection tests                                                                                                               | Tools move to the server, on synthetic data     |
| 5     | **Self-built simulated bank** (REST, fictional GBP accounts, HMAC-signed webhooks, idempotency, retries); KV pending events with a TTL; optional Plaid Sandbox adapter; CSV column mapping; deterministic subscription detection         | Simulator first                                 |
| 6     | Privacy settings, mode explanations, export, restore and delete tests, CSP, OWASP review, draft privacy, AI disclosure and terms                                                                                                         | Simpler: no personal data sent                  |
| 7     | Neuron budget guard, usage metrics without content, exhaustion UX                                                                                                                                                                        | Replaces money-based controls                   |
| 8     | Synthetic evaluation dataset (30+ scenarios), mock vs live results recorded                                                                                                                                                              | Same                                            |
| 9     | README, case study, ADRs, deployment of the Worker                                                                                                                                                                                       | Same                                            |

**Simplified or deferred:**

- AI on personal (non-demo) data (needs separate approval)
- user accounts and auth tokens, and Turnstile
- monetary circuit breakers
- IndexedDB
- encrypted backups
- on-device AI
- live banking (never)
- monitoring platforms (use the Worker's own counters)

## 3. AI model evaluation (Workers AI, verified 2 Dec 2026)

**Candidates:**

1. `@cf/openai/gpt-oss-20b`
2. `@cf/meta/llama-4-scout-17b-16e-instruct`
3. `@cf/mistralai/mistral-small-3.1-24b-instruct`
4. Fallback: `@cf/openai/gpt-oss-120b`

All four have function calling and a 128K context or more, and all are available on Free. Details are in ARCHITECTURE section 6.

**Method:**

- Run the same 30 synthetic scenarios through each candidate. Score:
  - tool selection accuracy
  - figures matching the tool results exactly
  - schema-valid output rate
  - parsing accuracy for date, amount and category
  - unsupported-advice refusals
  - latency
  - neurons per request
- Record the actual results. Don't invent them.

**Daily capacity on gpt-oss-20b** (estimates; reasoning tokens add to output):

| Request                           | Tokens (in / out)                        | Neurons   | Per day within 9,000 |
| --------------------------------- | ---------------------------------------- | --------- | -------------------- |
| Assistant question, 3 model calls | 10,500 / about 2,400 including reasoning | about 260 | about 35             |
| Spending insight                  | 3,000 / 600                              | about 71  | about 125            |
| Parse or categorise               | 1,200 / 150                              | about 26  | about 340            |

That's enough for a recruiter demo, roughly a few dozen interactions a day shared across all visitors. Larger models halve or quarter this.

**Measured in Phase 3c (3 Dec 2026):** the estimates above were far too high. Real calls on `gpt-oss-120b` used about 18 neurons per parse and 22 per insight; on Llama 4 Scout about 10 and 12. Within 9,000 neurons a day that is roughly 400–900 demo interactions. See [AI_EVALUATION.md](AI_EVALUATION.md).

## 4. Operating costs

| Item           | Service                                                | Cost   |
| -------------- | ------------------------------------------------------ | ------ |
| Frontend       | GitHub Pages                                           | £0     |
| Backend        | Cloudflare Workers Free                                | £0     |
| AI inference   | Workers AI free allocation                             | £0     |
| Storage        | localStorage (browser), Workers KV Free                | £0     |
| Banking        | Self-built simulator; Plaid Sandbox (optional)         | £0     |
| Testing and CI | Vitest, Playwright, GitHub Actions (public repository) | £0     |
| **Total**      |                                                        | **£0** |

Free-tier policies may change. Section 1 covers how the app degrades if they do.

## 5. Local AI (evaluation only, not implemented)

These facts come from general knowledge and should be re-verified before use.

|                  | WebLLM (in the browser)                                                             | Ollama (local runtime)                                                |
| ---------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Cost             | £0                                                                                  | £0                                                                    |
| Privacy          | Runs on the device: nothing leaves the browser                                      | Runs on the developer's machine                                       |
| Requirements     | WebGPU browser; models typically about 1–5 GB to download; several GB of GPU memory | Installed app; 8–16 GB RAM for 7–8B models                            |
| Tool calling     | Limited, depends on the model                                                       | Supported for some models                                             |
| Recruiter access | Poor: large download, many devices lack WebGPU                                      | None: local only                                                      |
| Fit              | Possible future "private mode" for personal data                                    | Useful as a free local development provider behind the same interface |

**Recommendation:** neither is needed for the public demo. Ollama could be added later as a development-only provider. WebLLM is the natural route if AI on personal data is ever wanted without sending anything away.

## 6. Prioritised improvements (updated)

1. JSON backup and restore, plus a separate demo mode (Phase 1)
2. Consolidated finance engine with edge-case tests (Phase 1)
3. Model additions decision (Phase 1)
4. Meta CSP before AI text is rendered (Phase 3)
5. Update ESLint (the `cross-spawn` advisory); pin Actions to SHAs
6. Dependabot alerts and secret scanning
7. Mock providers, so tests never use the free allocation
8. Playwright smoke tests

## 7. Decisions needed before Phase 1

1. Approve revision 2: Workers + Workers AI + KV, simulator first, AI on demo data only.
2. The separate demo mode: a new storage key, with today's "Demo data" switch becoming a mode switch.
3. Phase 1 model additions: which of transfers, refunds, merchant, accounts and rules.
4. Commit the planning docs (still uncommitted on `docs/phase-0-audit`).

## Revision 1 decisions withdrawn

- Anthropic Haiku 5.5 as the default provider. It was paid and needed prepaid or pay-as-you-go billing.
- Render or Express hosting, and the monetary circuit breaker.
- Running tools in the browser on personal data.
- Revision 1's USD cost table (about $0.55 to $6 a month).
