import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node20',
  clean: true,
  // shared exports TypeScript source, so bundle it in instead of requiring it at runtime.
  noExternal: ['@receipt-ai/shared'],
});
