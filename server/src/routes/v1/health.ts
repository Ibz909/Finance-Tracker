import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { version } from '../../../../package.json';
import type { AppEnv } from '../../env';
import { ErrorSchema } from '../../schemas';

const HealthSchema = z
  .object({
    status: z.literal('ok'),
    version: z.string().openapi({ example: '0.1.0' }),
    time: z.string().openapi({ example: '2026-12-03T12:00:00.000Z' }),
  })
  .openapi('Health');

const route = createRoute({
  method: 'get',
  path: '/health',
  summary: 'Service health',
  description: 'Confirms the API is running. Reveals no configuration.',
  responses: {
    200: { description: 'Running', content: { 'application/json': { schema: HealthSchema } } },
    500: { description: 'Misconfigured', content: { 'application/json': { schema: ErrorSchema } } },
  },
});

export function healthRoutes(now: () => Date) {
  return new OpenAPIHono<AppEnv>().openapi(route, (c) =>
    c.json({ status: 'ok' as const, version, time: now().toISOString() }, 200),
  );
}
