// @vitest-environment node
import path from 'node:path';
import { ESLint } from 'eslint';
import ts from 'typescript';
import tseslint from 'typescript-eslint';
import { describe, expect, test } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');

// Type-aware rules need files on disk. These probes are virtual, so switch them off.
const eslint = new ESLint({
  cwd: root,
  overrideConfig: [
    { ...tseslint.configs.disableTypeChecked, languageOptions: { parserOptions: { projectService: false, program: null } } },
  ],
});

async function lint(file: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath: path.join(root, file) });
  return result?.messages.map((message) => message.ruleId ?? message.message) ?? [];
}

/** Compiles one virtual file with the settings of tsconfig.pure.json. */
function pureTypeErrors(code: string) {
  const configPath = path.join(root, 'tsconfig.pure.json');
  const { options } = ts.getParsedCommandLineOfConfigFile(configPath, {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: () => undefined,
  }) ?? { options: {} };
  const file = path.join(root, 'src/engine/probe.ts');
  const host = ts.createCompilerHost(options);
  const original = host.getSourceFile.bind(host);
  host.getSourceFile = (name, target) =>
    name === file ? ts.createSourceFile(name, code, target) : original(name, target);
  return ts.getPreEmitDiagnostics(ts.createProgram([file], options, host)).length;
}

describe('imports between layers (TECHNICAL_DESIGN.md §3)', () => {
  test.each([
    ['src/engine/probe.ts', "import '../app/theme';"],
    ['src/engine/probe.ts', "import '../config/settings';"],
    ['src/engine/probe.ts', "import './../app/theme';"],
    ['src/engine/probe.ts', "import '/src/app/theme';"],
    ['src/engine/probe.ts', "export * from '../app/theme';"],
    ['src/engine/probe.ts', "import type { Theme } from '../app/theme'; export type T = Theme;"],
    ['src/engine/deep/probe.ts', "import '../../features/home/HomeScreen';"],
    ['src/engine/probe.ts', "import 'react';"],
    ['src/engine/probe.tsx', "import 'react';"],
    ['src/engine/probe.js', "import 'react';"],
    ['src/game/probe.ts', "import '../persistence/db';"],
    ['src/progression/probe.ts', "import 'idb';"],
    ['src/persistence/probe.ts', "import '../features/home/HomeScreen';"],
  ])('%s may not contain: %s', async (file, code) => {
    expect(await lint(file, code)).toContain('no-restricted-imports');
  });

  test.each([
    ['src/engine/probe.ts', "import './grid';"],
    ['src/game/probe.ts', "import '../engine/grid';"],
    ['src/persistence/probe.ts', "import 'idb'; import '../progression/xp';"],
    ['src/features/play/probe.ts', "import 'react'; import '../../persistence/storage';"],
  ])('%s may contain: %s', async (file, code) => {
    expect(await lint(file, code)).toEqual([]);
  });
});

describe('rule modules are deterministic', () => {
  const FORBIDDEN: [group: string, code: string][] = [
    ['randomness', 'export const a = Math.random();'],
    ['randomness', "export const a = Math['random']();"],
    ['randomness', 'export const a = Math[`random`]();'],
    ['randomness', 'export const f = (key: "random") => Math[key]();'],
    ['randomness', 'const { random } = Math; export const a = random();'],
    ['randomness', 'const M = Math; export const a = M.random();'],
    ['randomness', 'export const a = globalThis.Math.random();'],
    ['randomness', "export const a = globalThis['Math'].random();"],
    ['randomness', 'export const a = crypto.randomUUID();'],
    ['current time', 'export const a = Date.now();'],
    ['current time', 'export const a = globalThis.Date.now();'],
    ['current time', 'export const a = Date();'],
    ['current time', 'export const a = new Date();'],
    ['current time', 'export const a = new globalThis.Date();'],
    ['current time', 'const D = Date; export const a = new D();'],
    ['current time', 'const { now } = Date; export const a = now();'],
    ['current time', 'export const a = performance.now();'],
    ['local time zone', 'export const a = new Date(2027, 1, 1);'],
    ['local time zone', "export const a = new Date('2027-01-01T00:00');"],
    ['local time zone', 'export const f = (day: string) => new Date(`${day}T00:00`);'],
    ['local time zone', "export const a = Date.parse('2027-01-01T00:00');"],
    ['local time zone', 'export const f = (ms: number) => new Date(ms).getHours();'],
    ['local time zone', "export const f = (ms: number) => new Date(ms)['getDate']();"],
    ['local time zone', 'export const f = (date: Date) => { const { getDay } = date; return getDay; };'],
    ['local time zone', 'export const f = (ms: number) => new Date(ms).getTimezoneOffset();'],
    ['local time zone', 'export const f = (ms: number) => new Date(ms).toLocaleDateString();'],
    ['local time zone', 'export const a = Intl.DateTimeFormat().resolvedOptions().timeZone;'],
    ['locale', 'export const f = (words: string[]) => words.sort((a, b) => a.localeCompare(b));'],
    ['locale', 'export const f = (words: string[]) => words.sort(new Intl.Collator().compare);'],
    ['locale', 'export const f = (word: string) => word.toLocaleUpperCase();'],
    ['browser and runtime', 'export const a = window.innerWidth;'],
    ['browser and runtime', 'export const a = document.title;'],
    ['browser and runtime', "void fetch('x');"],
    ['browser and runtime', 'setTimeout(() => undefined, 1);'],
    ['browser and runtime', 'console.log(1);'],
    ['browser and runtime', 'export const a = process.env;'],
    ['browser and runtime', "export const a = new Function('return Date.now()');"],
    ['browser and runtime', 'export const a = import.meta.env;'],
    ['browser and runtime', "export const a = import('../app/theme');"],
    ['browser and runtime', "export type T = import('../app/theme').X;"],
    ['ways around the compiler', 'declare const document: { title: string }; export const a = document.title;'],
    ['ways around the compiler', '/// <reference lib="dom" />\nexport const a = 1;'],
  ];

  test.each(FORBIDDEN)('rejects %s: %s', async (_group, code) => {
    expect(await lint('src/game/probe.ts', code)).toContain('local/pure-module');
  });

  test.each(['src/game/probe.tsx', 'src/game/probe.js', 'src/game/deep/er/probe.mjs'])('covers %s', async (file) => {
    expect(await lint(file, 'export const a = Math.random();')).toContain('local/pure-module');
  });

  test('rejects JSX', async () => {
    expect(await lint('src/game/probe.tsx', 'export const a = <p />;')).toContain('local/pure-module');
  });

  test.each([
    '/* eslint-disable */\nexport const a = Math.random();',
    '// eslint-disable-next-line\nexport const a = Math.random();',
    'export const a = Math.random(); // eslint-disable-line local/pure-module',
    '/* eslint local/pure-module: "off" */\nexport const a = Math.random();',
  ])('a comment cannot switch the rule off: %s', async (code) => {
    const messages = await lint('src/game/probe.ts', code);
    expect(messages).toContain('local/pure-module');
    expect(messages.join()).toContain('noInlineConfig');
  });

  test.each(['// @ts-ignore', '// @ts-expect-error: a long enough reason', '// @ts-nocheck'])(
    'rejects the compiler override %s',
    async (comment) => {
      expect(await lint('src/game/probe.ts', `${comment}\nexport const a = 1;`)).toContain('@typescript-eslint/ban-ts-comment');
    },
  );

  test.each([
    "export const a = 'Math.random() and Date.now() and window';",
    '// Math.random(), new Date(), localeCompare and document are only mentioned here.\nexport const a = 1;',
    '/* <reference lib="dom" /> is only text here */\nexport const a = 1;',
    'export const f = (rng: { random: () => number }) => rng.random();',
    'export const f = (window: number, document: number) => window + document;',
    'export const f = (Date: { now: () => number }) => Date.now();',
    'export const a = { window: 1, fetch: 2, random: 3 };',
    'export const f = (x: number) => Math.floor(Math.max(x, 1));',
    'export const f = (ms: number) => new Date(ms).toISOString().slice(0, 10);',
    'export const f = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).getUTCDay();',
    'export const f = (words: string[]) => [...words].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));',
    'export const f = (cells: Uint8Array) => new Map(Object.entries({ a: cells.length }));',
    'export interface Clock { now: Date; zone: Intl.DateTimeFormat }',
  ])('accepts harmless code: %s', async (code) => {
    expect(await lint('src/game/probe.ts', code)).toEqual([]);
  });

  test('other layers may use the clock', async () => {
    expect(await lint('src/app/probe.ts', 'export const a = Date.now();')).toEqual([]);
  });

  test('the compiler rejects browser types on its own', () => {
    expect(pureTypeErrors('export const a = 1 + 1;')).toBe(0);
    expect(pureTypeErrors('export const a = document.title;')).toBeGreaterThan(0);
    expect(pureTypeErrors('export const a = window.innerWidth;')).toBeGreaterThan(0);
  });
});
