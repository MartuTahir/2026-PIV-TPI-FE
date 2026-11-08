import { defineConfig } from 'vitest/config';

/**
 * Base Vitest configuration consumed by the Angular unit-test builder
 * (`@angular/build:unit-test` with `runnerConfig: true` in angular.json).
 *
 * The default 5 second per-test timeout is too tight when the suite runs on a
 * machine under load (parallel workers, other builds): TestBed-heavy specs that
 * normally finish in ~2s can exceed it and flake. 20s keeps the assertion
 * behavior identical while removing that source of noise.
 */
export default defineConfig({
  test: {
    // Angular copies this block into its Vitest project. Keep a small default worker
    // limit so TestBed-heavy suites do not starve one another during component compilation.
    maxWorkers: process.env['VITEST_MAX_WORKERS'] ? Number(process.env['VITEST_MAX_WORKERS']) : 2,
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
