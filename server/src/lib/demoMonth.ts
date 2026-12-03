import { z } from '@hono/zod-openapi';
import { DEMO_MONTHS } from '../../../src/shared/demo/demoData';
import { currentMonthKey, formatMonthLabel, shiftMonth } from '../../../src/utils/dates';
import { ApiError } from './errors';

export const MonthQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use the format YYYY-MM, like 2026-11')
    .optional()
    .openapi({ param: { name: 'month', in: 'query' }, example: '2026-11' }),
});

/** The requested month, defaulting to this one; refuses months the demo doesn't cover. */
export function demoMonth(requested: string | undefined, now: Date): string {
  const latest = currentMonthKey(now);
  const earliest = shiftMonth(latest, -(DEMO_MONTHS - 1));
  const month = requested ?? latest;
  if (month < earliest || month > latest) {
    throw new ApiError(
      400,
      'BAD_REQUEST',
      `The demo covers ${formatMonthLabel(earliest)} to ${formatMonthLabel(latest)}.`,
    );
  }
  return month;
}
