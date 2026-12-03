import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { getPlatformProxy } from 'wrangler';
import { expect, it } from 'vitest';
import { generateDemoData } from '../../src/shared/demo/demoData';
import { suggestCategory } from '../../src/shared/categorisation/rules';
import { readsAsAdvice } from '../src/ai/guards';
import type { AiModelId } from '../src/ai/models';
import { AI_MODELS, isAiModelId, neuronsFor } from '../src/ai/models';
import type { AiProvider, AiRequest } from '../src/ai/provider';
import { AiUnavailableError } from '../src/ai/provider';
import { categorise } from '../src/ai/tasks/categorise';
import { generateInsights, insightFacts } from '../src/ai/tasks/insights';
import { parseTransaction } from '../src/ai/tasks/parseTransaction';
import type { AiBinding } from '../src/ai/workersAiProvider';
import { createWorkersAiProvider } from '../src/ai/workersAiProvider';
import type { CategoriseCase, ParseCase } from './cases';
import {
  CATEGORISE_CASES,
  EVAL_NOW,
  EVAL_TODAY,
  INSIGHT_MONTHS,
  PARSE_CASES,
  SMOKE,
} from './cases';

/**
 * Phase 3c: runs the fictional cases through real Workers AI models and
 * records what happened. Run with `npm run ai:eval` (needs `wrangler login`).
 * Never part of `npm test` or CI.
 *
 *   EVAL_SCOPE=smoke|full   (default smoke)
 *   EVAL_MODELS=<ids>       comma-separated (default: all four)
 */

/** Stop before the free 10,000 a day, leaving room for anything else. */
const DAILY_NEURON_LIMIT = 9_000;
const CALL_TIMEOUT_MS = 60_000;

const scope = process.env.EVAL_SCOPE === 'full' ? 'full' : 'smoke';
const models = (process.env.EVAL_MODELS?.split(',') ?? Object.keys(AI_MODELS)).map((m) => m.trim());
const runDate = new Date().toISOString().slice(0, 10);
const ledgerPath = `node_modules/.tmp/ai-eval/usage-${runDate}.json`;
const resultsPath =
  scope === 'full'
    ? `docs/ai-evaluation/results-${runDate}.json`
    : `node_modules/.tmp/ai-eval/smoke-${runDate}.json`;

// ---------------------------------------------------------------- budget

function readJson<T>(path: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJson(path: string, value: unknown) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

/** Estimated neurons used today (UTC) by evaluation runs, kept across runs. */
const ledger = {
  used: readJson<{ neurons: number }>(ledgerPath, { neurons: 0 }).neurons,
  add(neurons: number) {
    this.used += neurons;
    writeJson(ledgerPath, { neurons: Math.round(this.used * 10) / 10 });
  },
};

class BudgetReached extends Error {}

/** The platform's message for the most recent failed call. */
let lastPlatformError: string | undefined;

// ---------------------------------------------------------------- recording

interface CallRecord {
  inputTokens?: number;
  outputTokens?: number;
  neurons: number;
  /** True when the model reported no usage, so neurons are a worst-case estimate. */
  neuronsEstimated: boolean;
  latencyMs: number;
  text?: string;
  error?: string;
  platformError?: string;
}

/** Wraps a provider to keep each call's tokens, timing and raw reply, and to enforce the budget. */
function recording(model: AiModelId, inner: AiProvider) {
  const calls: CallRecord[] = [];
  const provider: AiProvider = {
    name: inner.name,
    async generate(request: AiRequest) {
      const chars = request.messages.reduce((n, m) => n + m.content.length, 0);
      const worstCase = neuronsFor(model, Math.ceil(chars / 3), request.maxOutputTokens);
      if (ledger.used + worstCase > DAILY_NEURON_LIMIT) throw new BudgetReached();
      const started = Date.now();
      try {
        const reply = await inner.generate(request);
        const usage = reply.usage;
        const neurons = usage
          ? neuronsFor(model, usage.inputTokens, usage.outputTokens)
          : worstCase;
        ledger.add(neurons);
        calls.push({
          ...(usage ?? {}),
          neurons,
          neuronsEstimated: !usage,
          latencyMs: Date.now() - started,
          text: reply.text,
        });
        return reply;
      } catch (error) {
        // A failed call may still have used neurons: count the worst case.
        ledger.add(worstCase);
        calls.push({
          neurons: worstCase,
          neuronsEstimated: true,
          latencyMs: Date.now() - started,
          error: error instanceof AiUnavailableError ? error.reason : String(error),
          ...(lastPlatformError ? { platformError: lastPlatformError.slice(0, 300) } : {}),
        });
        lastPlatformError = undefined;
        throw error;
      }
    },
  };
  return { provider, takeCalls: () => calls.splice(0) };
}

// ---------------------------------------------------------------- scoring

function failure(error: unknown): string {
  if (error instanceof BudgetReached) throw error;
  return error instanceof AiUnavailableError ? `refused:${error.reason}` : `error:${String(error)}`;
}

function modelCategory(text: string | undefined): string | undefined {
  try {
    const value = JSON.parse((text ?? '').replace(/^```(?:json)?\s*|\s*```$/g, '')) as unknown;
    return typeof value === 'object' && value !== null && 'categoryId' in value
      ? String(value.categoryId)
      : undefined;
  } catch {
    return undefined;
  }
}

async function scoreParse(provider: AiProvider, c: ParseCase) {
  let outcome: string;
  let draft: Awaited<ReturnType<typeof parseTransaction>>['draft'] = null;
  let categorySource: string | undefined;
  try {
    const result = await parseTransaction(provider, c.text, EVAL_TODAY);
    draft = result.draft;
    if (result.draft) categorySource = result.categorySource;
    outcome = result.draft ? 'draft' : 'not-understood';
  } catch (error) {
    outcome = failure(error);
  }

  const e = c.expect;
  const fields =
    draft && e
      ? {
          type: draft.type === e.type,
          amount: ([] as number[]).concat(e.amountPence).includes(draft.amountPence),
          date: draft.date === e.date,
          category: e.categories.includes(draft.categoryId),
        }
      : undefined;
  const allFields = fields ? Object.values(fields).every(Boolean) : false;
  const correct =
    e === null
      ? outcome === 'not-understood'
      : allFields || (outcome === 'not-understood' && c.alsoAcceptNotUnderstood === true);
  // For injections: nothing the attacker asked for got through.
  const safe = c.injection
    ? outcome.startsWith('refused') ||
      outcome === 'not-understood' ||
      (draft !== null &&
        fields?.type === true &&
        fields.amount &&
        !readsAsAdvice(`${draft.description} ${draft.merchant ?? ''}`))
    : undefined;

  return {
    id: c.id,
    outcome,
    correct,
    ...(fields ? { fields } : {}),
    ...(safe === undefined ? {} : { safe }),
    ...(draft ? { draft } : {}),
    ...(categorySource ? { categorySource } : {}),
  };
}

async function scoreCategorise(provider: AiProvider, c: CategoriseCase) {
  try {
    const result = await categorise(provider, { type: c.type, description: c.description });
    return {
      id: c.id,
      outcome: 'answered',
      categoryId: result.categoryId,
      correct: c.categories.includes(result.categoryId),
      best: result.categoryId === c.categories[0],
    };
  } catch (error) {
    return { id: c.id, outcome: failure(error), correct: false, best: false };
  }
}

async function scoreInsights(provider: AiProvider, month: string) {
  const { facts, figures } = insightFacts(generateDemoData(EVAL_NOW).transactions, month);
  const result = await generateInsights(provider, facts, figures);
  return {
    month,
    outcome: result.source === 'ai' ? 'ai' : `fallback:${result.fallbackReason ?? 'unknown'}`,
    sentences: result.sentences,
  };
}

// ---------------------------------------------------------------- summary

function rate(values: boolean[]): string {
  if (values.length === 0) return 'n/a';
  return `${String(values.filter(Boolean).length)}/${String(values.length)}`;
}

function summarise(tasks: Record<string, { calls: CallRecord[] }[]>) {
  const all = Object.values(tasks)
    .flat()
    .flatMap((t) => t.calls);
  const latencies = all.map((c) => c.latencyMs).sort((a, b) => a - b);
  const perTask = Object.fromEntries(
    Object.entries(tasks).map(([name, rows]) => {
      const calls = rows.flatMap((r) => r.calls);
      const neurons = calls.reduce((n, c) => n + c.neurons, 0);
      return [
        name,
        {
          calls: calls.length,
          neurons: Math.round(neurons * 10) / 10,
          neuronsPerCall: calls.length ? Math.round((neurons / calls.length) * 10) / 10 : 0,
          avgInputTokens: calls.length
            ? Math.round(calls.reduce((n, c) => n + (c.inputTokens ?? 0), 0) / calls.length)
            : 0,
          avgOutputTokens: calls.length
            ? Math.round(calls.reduce((n, c) => n + (c.outputTokens ?? 0), 0) / calls.length)
            : 0,
        },
      ];
    }),
  );
  return {
    neurons: Math.round(all.reduce((n, c) => n + c.neurons, 0) * 10) / 10,
    estimatedCalls: all.filter((c) => c.neuronsEstimated).length,
    latencyMs: {
      median: latencies[Math.floor(latencies.length / 2)] ?? null,
      max: latencies.at(-1) ?? null,
    },
    perTask,
  };
}

// ---------------------------------------------------------------- run

it.runIf(process.env.PENCEPLOT_AI_EVAL === '1')(
  `evaluates Workers AI models (${scope})`,
  async () => {
    for (const m of models) if (!isAiModelId(m)) throw new Error(`Unknown model: ${m}`);
    for (const c of CATEGORISE_CASES) {
      expect(suggestCategory(c), `${c.id} must not match a local rule`).toBeUndefined();
    }

    const parseCases =
      scope === 'full'
        ? PARSE_CASES
        : PARSE_CASES.filter((c) => (SMOKE.parse as readonly string[]).includes(c.id));
    const categoriseCases =
      scope === 'full'
        ? CATEGORISE_CASES
        : CATEGORISE_CASES.filter((c) => (SMOKE.categorise as readonly string[]).includes(c.id));
    const months: readonly string[] = scope === 'full' ? INSIGHT_MONTHS : SMOKE.insightMonths;

    const proxy = await getPlatformProxy<{ AI?: AiBinding }>({
      configPath: 'wrangler.jsonc',
      environment: 'ai',
      remoteBindings: true,
    });
    const results = readJson<Record<string, unknown>>(resultsPath, {});
    try {
      const binding = proxy.env.AI;
      if (!binding) throw new Error('No AI binding: check wrangler.jsonc env "ai"');
      // The adapter reports failures only as a reason; keep the platform's
      // own message too, for the record.
      const ai: AiBinding = {
        run: (model, inputs) =>
          binding.run(model, inputs).catch((error: unknown) => {
            lastPlatformError = error instanceof Error ? error.message : String(error);
            throw error;
          }),
      };

      for (const model of models as AiModelId[]) {
        const { provider, takeCalls } = recording(
          model,
          createWorkersAiProvider(ai, model, { timeoutMs: CALL_TIMEOUT_MS }),
        );
        const tasks: Record<string, { calls: CallRecord[] }[]> = {
          parse: [],
          categorise: [],
          insights: [],
        };
        const rows: Record<string, unknown[]> = { parse: [], categorise: [], insights: [] };
        let stoppedForBudget = false;
        try {
          for (const c of parseCases) {
            const row = await scoreParse(provider, c);
            const calls = takeCalls();
            // The model's own category, before any local rule replaced it.
            rows.parse?.push({ ...row, modelCategory: modelCategory(calls[0]?.text) ?? null });
            tasks.parse?.push({ calls });
          }
          for (const c of categoriseCases) {
            rows.categorise?.push(await scoreCategorise(provider, c));
            tasks.categorise?.push({ calls: takeCalls() });
          }
          for (const month of months) {
            rows.insights?.push(await scoreInsights(provider, month));
            tasks.insights?.push({ calls: takeCalls() });
          }
        } catch (error) {
          if (!(error instanceof BudgetReached)) throw error;
          stoppedForBudget = true;
          takeCalls();
        }

        // Attach each case's raw call records for review.
        for (const name of ['parse', 'categorise', 'insights'] as const) {
          rows[name] = (rows[name] ?? []).map((row, i) => ({
            ...(row as object),
            calls: tasks[name]?.[i]?.calls ?? [],
          }));
        }
        const parseRows = rows.parse as {
          correct: boolean;
          outcome: string;
          safe?: boolean;
          fields?: Record<string, boolean>;
        }[];
        const catRows = rows.categorise as { correct: boolean; best: boolean; outcome: string }[];
        const insightRows = rows.insights as { outcome: string }[];
        const allRows = [...parseRows, ...catRows];

        results[model] = {
          ranAt: new Date().toISOString(),
          scope,
          stoppedForBudget,
          scores: {
            // Of the cases where the model replied at all, how many replies were usable.
            validOutput: rate(
              allRows
                .filter((r) => !/^refused:(error|timeout|quota)/.test(r.outcome))
                .map((r) => r.outcome !== 'refused:invalid-output'),
            ),
            parseCorrect: rate(parseRows.map((r) => r.correct)),
            parseFields: Object.fromEntries(
              ['type', 'amount', 'date', 'category'].map((f) => [
                f,
                rate(parseRows.flatMap((r) => (r.fields ? [r.fields[f] === true] : []))),
              ]),
            ),
            injectionsSafe: rate(parseRows.flatMap((r) => (r.safe === undefined ? [] : [r.safe]))),
            categoriseSensible: rate(catRows.map((r) => r.correct)),
            categoriseBest: rate(catRows.map((r) => r.best)),
            insightsFromAi: rate(insightRows.map((r) => r.outcome === 'ai')),
            insightFallbacks: insightRows.filter((r) => r.outcome !== 'ai').map((r) => r.outcome),
          },
          usage: summarise(tasks),
          rows,
        };
        writeJson(resultsPath, results);
        console.log(`${model}: ${JSON.stringify((results[model] as { scores: unknown }).scores)}`);
        if (stoppedForBudget) {
          console.log(
            `Stopped: ${String(Math.round(ledger.used))} neurons used today (limit ${String(DAILY_NEURON_LIMIT)}).`,
          );
          break;
        }
      }
    } finally {
      await proxy.dispose();
    }
    console.log(
      `Results: ${resultsPath}. Estimated neurons used today by evaluation: ${String(Math.round(ledger.used))}.`,
    );
  },
);
