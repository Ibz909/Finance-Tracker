# PencePlot API (Cloudflare Worker)

A small Hono API for the PencePlot demo. It works only with synthetic data and never receives anyone's personal financial records. It is not deployed yet.

## Run it locally

```bash
npm run worker:dev
```

It serves on http://localhost:8787. No Cloudflare account, keys or payment method are needed.

| Route                                    | What it returns                                                                           |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- |
| `GET /api/v1/health`                     | Status, app version and server time                                                       |
| `GET /api/v1/demo/summary?month=YYYY-MM` | One month of the fictional demo: income, spending, net and spending by category, in pence |
| `GET /api/v1/openapi.json`               | The OpenAPI 3.1 description, generated from the Zod schemas                               |

## Checks

- `npm test` runs the Worker's tests (the `server` Vitest project) with the app's.
- `npm run worker:build` bundles the Worker without deploying it, to catch bundling errors and size problems.

## Protections

- **Request IDs:** every response has an `X-Request-Id`, also given in error bodies and logs. IDs sent by clients are ignored.
- **Errors:** always `{ "error": { "code", "message", "requestId" } }`, with no internal details.
- **Config:** `ENVIRONMENT` and `ALLOWED_ORIGINS` (in `wrangler.jsonc`) are validated; invalid settings return a generic 500.
- **Headers:** `Content-Security-Policy: default-src 'none'`, `nosniff`, `no-referrer`, HSTS and `Cache-Control: no-store`.
- **CORS:** only the listed origins may read responses in a browser. **CORS is not authentication or access control**: any non-browser client can still call the API, so nothing here may depend on it.
- **Limits:** request bodies up to 8 KB; 60 requests a minute per client.
- **Logs:** method, path, status, duration and request ID. Never bodies, query values, headers or IP addresses.
- **Telemetry:** Wrangler's usage telemetry is turned off in `wrangler.jsonc`.
