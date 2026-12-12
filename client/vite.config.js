import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/ — vitest/config's defineConfig also types the `test` block.
export default defineConfig({
  plugins: [react()],
  server: {
    // The browser only ever talks to the Vite origin, so dev needs no CORS.
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
  },
});
