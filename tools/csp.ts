import type { Plugin } from 'vite';

/**
 * The least the current app needs. docs/TECHNICAL_DESIGN.md §10 lists what M5 and M6 add.
 * A <meta> policy cannot restrict who may embed the page: frame-ancestors needs a server header.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Adds the policy to production builds. The dev server needs inline styles and a WebSocket. */
export function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
        // First in <head>: a policy does not cover what comes before it.
        injectTo: 'head-prepend',
      },
    ],
  };
}
