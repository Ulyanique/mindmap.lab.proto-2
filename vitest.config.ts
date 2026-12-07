import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // node — для чистой логики, jsdom — для форматов (OPML разбирается через DOMParser)
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
  },
});
