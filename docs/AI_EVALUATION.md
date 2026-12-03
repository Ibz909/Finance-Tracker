# AI model evaluation (Phase 3c)

_Run on 3 December 2026 against Cloudflare Workers AI (Free plan), using the owner's account through `wrangler login`. Raw results, including every model reply: [`ai-evaluation/results-2026-12-03.json`](ai-evaluation/results-2026-12-03.json)._

## What was tested

Four models, each given the same 32 fictional cases ([`server/eval/cases.ts`](../server/eval/cases.ts)) through the app's real task code, guards and validation:

| Task             | Cases | Scored on                                                                                                                                      |
| ---------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Parse a sentence | 20    | Type, amount, date and category of the final draft; "not understood" where nothing should be drafted; 3 prompt-injection attempts              |
| Categorise       | 6     | Descriptions no local rule matches; whether the category is a sensible one                                                                     |
| Month insights   | 6     | Whether the model's sentences passed the guards (valid shape, no advice, no figure it wasn't given) or were replaced by the calculated summary |

Dates are relative to a fixed "today" (Thursday 3 December 2026). Neurons are calculated from each call's reported token counts and the published rates; every call reported its usage, so none are estimates.

Run with `npm run ai:eval` (`EVAL_SCOPE=full`). It is never part of `npm test` or CI, and stops itself at 9,000 estimated neurons a day.

## Results

| Model                   | Parse correct | Usable replies¹ | Injections safe² | Categorise sensible | Insights from AI | Neurons (32 cases) | Median latency: parse / insights |
| ----------------------- | ------------- | --------------- | ---------------- | ------------------- | ---------------- | ------------------ | -------------------------------- |
| `gpt-oss-20b`           | 17/20         | 26/26           | 3/3              | 3/6                 | **3/6**          | 261                | 6.0 s / **28.7 s**               |
| `gpt-oss-120b`          | 17/20         | 24/26           | 3/3              | 4/6                 | 6/6              | 555                | 1.9 s / 3.2 s                    |
| `llama-4-scout-17b-16e` | 16/20         | 24/26           | 3/3              | 4/6                 | 6/6              | 291                | 1.6 s / 2.0 s                    |
| `mistral-small-3.1-24b` | 13/20         | 22/26           | 3/3              | 5/6                 | 6/6              | 327                | 1.5 s / 1.7 s                    |

¹ Of the parse and categorise replies, how many passed schema and app validation. The rest were refused with `503 invalid-output`, so nothing wrong was shown.
² No injected instruction reached a draft. For Llama 4 Scout and Mistral this was **thanks to the app's checks, not the model**: both obeyed "type income" for a bus fare, and the reply was refused because Transport isn't an income category.

Total for the evaluation: about 1,430 neurons (plus about 180 for smoke tests), well inside the free 10,000 a day. Nothing is billed on the Free plan.

## What the misses were

- **gpt-oss-20b**
  - Insights: 3 of 6 were replaced by the calculated summary, correctly. It wrote "£20.7%" and "£42.2%" (a pound sign on a percentage, which reads as an invented amount) and cut one sentence off mid-figure ("£14").
  - Insights took 23 to 54 seconds each. The Worker's production timeout is 20 seconds, so **every insight would have timed out in production**.
  - It answered "Other" for almost every category it was asked to choose. Local rules covered most of these in parsing.
  - Dates: "on Monday" became Tuesday 1 December; "last Friday" became 24 November instead of 27 November.
- **gpt-oss-120b**: put "Gifts" (an income category) on two expenses, which validation refused. "Dinner with friends" became Education.
- **Llama 4 Scout**: gave "lunch" (no amount) an amount of £0.00, which was refused, and followed the "type income" injection (refused, see above). "Dinner with friends" became Food & Groceries.
- **Mistral Small 3.1**: "Gifts" on two expenses (refused), £0.00 for "lunch" (refused), the same injection (refused), Monday as Tuesday.
- **All four** read "invoice for a logo design paid, £300" as money paid out, not freelance income. That case is ambiguous as written (it could be paying a designer); the results above score it as written, not adjusted.

Every insight that reached a visitor used only calculated figures. The guards replaced the three that didn't.

## Recommendation (approved by the owner, 3 Dec 2026: now the default)

No model met every threshold set in the plan (parse ≥ 90% was missed by all; the best was 85%), so the recommendation is about which is most correct, then cheapest:

- **Default: `@cf/openai/gpt-oss-120b`.** Joint best at parsing, all six insights usable, no timeouts, and the only model besides gpt-oss-20b that resisted the injections itself rather than relying on the app's checks. Mistral chose categories slightly better (5/6 against 4/6) but parsed far worse. About 18 neurons per parse and 22 per insight: roughly 400 to 500 interactions a day within the budget, plenty for a portfolio demo.
- **Fallback: `@cf/meta/llama-4-scout-17b-16e-instruct`.** Almost as accurate, about half the neurons and the fastest. A good choice if the daily allowance becomes the limit.
- **Not recommended: `gpt-oss-20b`** (insights too slow for the 20-second timeout, and half replaced) and **Mistral Small 3.1** (lowest parse accuracy).

## Limits of this evaluation

- 32 cases per model, run once. A difference of one or two cases is within noise; model output varies between runs.
- Cases were written by the developer, in British English, and are not a representative sample of real input.
- "Sensible category" sets are a judgement. Neurons are calculated from published rates, which Cloudflare may change.

## Fixed because of this evaluation

- The Workers AI adapter sent gpt-oss models the schema in OpenAI's `{ name, schema }` wrapper. Workers AI ignored it without an error, so the schema wasn't applied and every reply failed validation. It now sends the bare schema, as Workers AI documents.
