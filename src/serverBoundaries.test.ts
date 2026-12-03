import { describe, expect, it } from 'vitest';

// Every non-test source file in the app and in the API Worker, as text.
const appSources = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
});
const serverSources = import.meta.glob<string>(['../server/src/**/*.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

function importsMatching(sources: Record<string, string>, pattern: RegExp): string[] {
  return Object.entries(sources).flatMap(([file, text]) =>
    text
      .split('\n')
      .filter((line) => line.startsWith('import ') && pattern.test(line))
      .map((line) => `${file}: ${line}`),
  );
}

describe('code boundaries between the app and the API Worker', () => {
  it('finds files on both sides', () => {
    expect(Object.keys(appSources).length).toBeGreaterThan(50);
    expect(Object.keys(serverSources).length).toBeGreaterThan(5);
  });

  it('keeps the browser app free of the server and Hono, so its bundle is unchanged', () => {
    expect(importsMatching(appSources, /from '(hono|@hono\/|wrangler|[./]*server\/)/)).toEqual([]);
  });

  it('lets the server reuse only shared code, models and utilities from the app', () => {
    const offenders = importsMatching(serverSources, /from '(\.\.\/)+src\//).filter(
      (line) => !/src\/(shared|models|utils)\//.test(line),
    );
    expect(offenders).toEqual([]);
  });

  it('never reads environment files from the server code', () => {
    expect(importsMatching(serverSources, /\.env|dotenv/)).toEqual([]);
  });
});
