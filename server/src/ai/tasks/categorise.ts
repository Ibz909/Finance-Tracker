import { z } from 'zod';
import { CATEGORY_DEFINITIONS } from '../../../../src/shared/categories';
import { suggestCategory } from '../../../../src/shared/categorisation/rules';
import type { AiProvider, AiReply } from '../provider';
import { AiUnavailableError } from '../provider';
import { BASE_RULES, quoteAsData, runStructured } from '../run';

export interface CategoriseInput {
  type: 'expense' | 'income';
  description: string;
  merchant?: string | undefined;
}

export type CategoriseResult =
  { categoryId: string; source: 'rule' } | { categoryId: string; source: 'ai'; reply: AiReply };

const PROMPT = [
  BASE_RULES,
  'Choose the single best category for one UK transaction from the schema’s list.',
  'Use other_expense or other_income when nothing fits.',
].join('\n');

/** Local rules first; the model is asked only when none match. */
export async function categorise(
  provider: AiProvider | null,
  input: CategoriseInput,
): Promise<CategoriseResult> {
  const ruled = suggestCategory(input);
  if (ruled) return { categoryId: ruled, source: 'rule' };
  if (!provider) throw new AiUnavailableError('not-configured');

  const ids = CATEGORY_DEFINITIONS.filter((c) => c.type === input.type).map((c) => c.id) as [
    string,
    ...string[],
  ];
  const schema = z.object({ categoryId: z.enum(ids) });
  const { value, reply } = await runStructured(
    provider,
    {
      task: 'categorise',
      messages: [
        { role: 'system', content: PROMPT },
        { role: 'user', content: quoteAsData('Transaction', input) },
      ],
      jsonSchema: z.toJSONSchema(schema),
      maxOutputTokens: 200,
      input,
    },
    schema,
  );
  return { categoryId: value.categoryId, source: 'ai', reply };
}
