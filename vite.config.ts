import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { contentSecurityPolicy } from './tools/csp.ts';

export default defineConfig({
  // Relative URLs let the build run on any static host, including under a sub-path.
  base: './',
  plugins: [react(), contentSecurityPolicy()],
  define: { __BUILD_TIME__: JSON.stringify(Date.now()) },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'tests/unit/**/*.test.ts'],
  },
});
