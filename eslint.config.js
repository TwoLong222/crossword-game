import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import { pureModule } from './tools/eslint-pure-module.js';

const LAYERS = [
  'engine', 'config', 'game', 'progression', 'content',
  'persistence', 'workers', 'ui', 'features', 'app',
];

/** What each layer may import. Mirrors the module table in docs/TECHNICAL_DESIGN.md §3. */
const ALLOWED = {
  engine: [],
  config: [],
  game: ['engine', 'config'],
  progression: ['game', 'engine', 'config'],
  content: ['engine', 'config'],
  persistence: ['progression', 'game', 'engine', 'config'],
  workers: ['engine', 'content', 'config'],
};
const PURE = ['engine', 'config', 'game', 'progression'];
const CODE = '*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}';
const TESTS = '**/*.test.{ts,tsx}';

const boundaryRules = Object.entries(ALLOWED).map(([layer, allowed]) => {
  const forbidden = LAYERS.filter((other) => other !== layer && !allowed.includes(other));
  const patterns = [
    {
      group: forbidden.flatMap((other) => [`../${other}`, `../${other}/**`, `**/../${other}/**`]),
      message: `src/${layer} may not import this layer (TECHNICAL_DESIGN.md §3).`,
    },
  ];
  if (PURE.includes(layer)) {
    patterns.push({
      regex: '^[^.]',
      message: `src/${layer} is pure and may not import packages (TECHNICAL_DESIGN.md §3).`,
    });
  }
  return {
    files: [`src/${layer}/**/${CODE}`],
    ignores: [TESTS],
    rules: { 'no-restricted-imports': ['error', { patterns }] },
  };
});

export default defineConfig(
  globalIgnores(['dist', 'test-results', 'playwright-report']),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
  },
  { files: ['src/**/*.{ts,tsx}'], extends: [reactHooks.configs.flat.recommended] },
  {
    files: ['public/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: Object.fromEntries(
        ['window', 'document', 'location', 'localStorage', 'HTMLScriptElement'].map((name) => [name, 'readonly']),
      ),
    },
  },
  ...boundaryRules,
  {
    files: PURE.map((layer) => `src/${layer}/**/${CODE}`),
    ignores: [TESTS],
    plugins: { local: { rules: { 'pure-module': pureModule } } },
    // Comments cannot switch rules off here. An attempt is itself reported.
    linterOptions: { noInlineConfig: true },
    rules: { 'local/pure-module': 'error' },
  },
  {
    files: PURE.map((layer) => `src/${layer}/**/*.{ts,tsx,mts,cts}`),
    ignores: [TESTS],
    rules: {
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true, 'ts-check': false },
      ],
    },
  },
);
