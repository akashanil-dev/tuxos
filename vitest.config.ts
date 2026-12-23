import { defineConfig } from 'vitest/config';

// Generous limits: they only matter when something is wrong, and a busy machine must not look like a bug.
export default defineConfig({ test: { environment: 'jsdom', maxWorkers: 4, testTimeout: 30_000, setupFiles: ['./vitest.setup.ts'] } });
