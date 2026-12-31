// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { createServer, build } from 'vite';
import { expect, test } from 'vitest';
import { CONTENT_SECURITY_POLICY } from '../../tools/csp';

const html = await readFile('index.html', 'utf8');

test('the production page has the exact policy, before any script', async () => {
  const result = await build({ logLevel: 'silent', build: { write: false } });
  const [bundle] = [result].flat();
  if (!bundle || !('output' in bundle)) throw new Error('unexpected build result');
  const page = bundle.output.find((file) => file.fileName === 'index.html');
  const source = page?.type === 'asset' ? String(page.source).replaceAll('&#39;', "'") : '';

  expect(source).toContain(`content="${CONTENT_SECURITY_POLICY}"`);
  expect(source.indexOf('Content-Security-Policy')).toBeLessThan(source.indexOf('<script'));
  expect(CONTENT_SECURITY_POLICY).toBe(
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'",
  );
});

test('the development page has no policy', async () => {
  const server = await createServer({ logLevel: 'silent', server: { middlewareMode: true, ws: false } });
  try {
    expect(await server.transformIndexHtml('/', html)).not.toContain('Content-Security-Policy');
  } finally {
    await server.close();
  }
});
