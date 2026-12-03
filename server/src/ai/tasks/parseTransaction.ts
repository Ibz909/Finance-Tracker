import { z } from 'zod';
import { PARSE_TEXT_MAX_LENGTH } from '../../../../src/shared/api/contracts';
import { CATEGORY_DEFINITIONS, getCategoryDefinition } from '../../../../src/shared/categories';
import { suggestCategory } from '../../../../src/shared/categorisation/rules';
import { DESCRIPTION_MAX_LENGTH, MERCHANT_MAX_LENGTH } from '../../../../src/models/transaction';
import type { IsoDate } from '../../../../src/utils/dates';
import { isValidIsoDate } from '../../../../src/utils/dates';
import { parsePoundsToPence } from '../../../../src/utils/money';
import type { AiProvider, AiReply } from '../provider';
import { AiUnavailableError } from '../provider';
import { BASE_RULES, quoteAsData, runStructured } from '../run';

/** Shared with the browser app, which limits the field to the same length. */
export { PARSE_TEXT_MAX_LENGTH };
/** A described transaction may be dated up to this many months ago. */
export const PARSE_MAX_MONTHS_AGO = 12;

const CATEGORY_IDS = CATEGORY_DEFINITIONS.filter((c) => c.type !== 'transfer').map((c) => c.id) as [
  string,
  ...string[],
];

/** What the model must return. Checked again, strictly, before use. */
const ModelSchema = z.object({
  understood: z.boolean(),
  type: z.enum(['expense', 'income']),
  amount: z.string().max(20),
  description: z.string().trim().max(DESCRIPTION_MAX_LENGTH),
  merchant: z.string().trim().max(MERCHANT_MAX_LENGTH).nullable(),
  categoryId: z.enum(CATEGORY_IDS),
  date: z.string().max(10),
});

export interface TransactionDraft {
  type: 'expense' | 'income';
  amountPence: number;
  description: string;
  merchant?: string;
  categoryId: string;
  date: IsoDate;
}

export type ParseResult =
  | { draft: TransactionDraft; categorySource: 'rule' | 'ai'; reply: AiReply }
  | { draft: null; reply: AiReply };

const PROMPT = [
  BASE_RULES,
  'Turn one short description of a single UK transaction into structured fields.',
  'amount: pounds as digits with up to two decimals, like "3.40"; no currency symbol.',
  'date: YYYY-MM-DD, worked out from the text relative to today; today if no date is given.',
  'description: a short neutral description. merchant: the business name, or null.',
  'categoryId: the best match from the schema; use other_expense or other_income if unsure.',
  'If the text does not describe a transaction, set understood to false.',
].join('\n');

function earliestDate(today: IsoDate): IsoDate {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - PARSE_MAX_MONTHS_AGO);
  return date.toISOString().slice(0, 10);
}

/**
 * Turns a sentence into a draft transaction for the user to check. The
 * draft is never saved here. Every field is re-validated: an amount the app
 * would reject, a future or too-old date, or a category of the wrong type
 * means the reply is refused. A local rule's category beats the model's.
 */
export async function parseTransaction(
  provider: AiProvider,
  text: string,
  today: IsoDate,
): Promise<ParseResult> {
  const { value, reply } = await runStructured(
    provider,
    {
      task: 'parse-transaction',
      messages: [
        { role: 'system', content: PROMPT },
        {
          role: 'user',
          content: `Today is ${today}.\n${quoteAsData('Transaction text', text)}`,
        },
      ],
      jsonSchema: z.toJSONSchema(ModelSchema),
      maxOutputTokens: 400,
      input: { text, today },
    },
    ModelSchema,
  );
  if (!value.understood) return { draft: null, reply };

  const amount = parsePoundsToPence(value.amount);
  const category = getCategoryDefinition(value.categoryId);
  const validDate =
    isValidIsoDate(value.date) && value.date <= today && value.date >= earliestDate(today);
  if (!amount.ok || !validDate || category?.type !== value.type || value.description === '') {
    throw new AiUnavailableError('invalid-output');
  }

  const merchant = value.merchant ?? undefined;
  const ruled = suggestCategory({ type: value.type, description: value.description, merchant });
  return {
    draft: {
      type: value.type,
      amountPence: amount.pence,
      description: value.description,
      ...(merchant ? { merchant } : {}),
      categoryId: ruled ?? value.categoryId,
      date: value.date,
    },
    categorySource: ruled ? 'rule' : 'ai',
    reply,
  };
}
