import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Loads apps/api/.env so tests can reach the local database.
    setupFiles: ['dotenv/config'],
  },
});
