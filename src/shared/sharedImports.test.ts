import { describe, expect, it } from 'vitest';

// Every source file under src/shared, as text (Vite loads them at test time).
const sources = import.meta.glob<string>(['./**/*.ts', '!./**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

// Shared code must run on the server later, so it may not pull in the UI.
const FORBIDDEN = [
  /from 'react/,
  /from 'lucide-react'/,
  /components\//,
  /constants\/categories'/,
  /hooks\//,
  /context\//,
  /features\//,
];

describe('src/shared', () => {
  it('has source files to check', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(5);
  });

  it('imports nothing from React, icons, the UI or feature folders', () => {
    const offenders = Object.entries(sources).flatMap(([file, text]) =>
      text
        .split('\n')
        .filter((line) => /^import (?!type)/.test(line) && FORBIDDEN.some((re) => re.test(line)))
        .map((line) => `${file}: ${line}`),
    );
    expect(offenders).toEqual([]);
  });
});
