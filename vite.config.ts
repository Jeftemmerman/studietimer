import { defineConfig } from 'vitest/config';

// Vite voor de app, Vitest voor de unit tests.
export default defineConfig({
  // relatieve paden: werkt op localhost én in een submap (bv. GitHub Pages)
  base: './',
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    target: ['es2022', 'chrome116', 'edge116'],
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
