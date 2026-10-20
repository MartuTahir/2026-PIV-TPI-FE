import { defineConfig } from 'vitest/config';

/**
 * Base Vitest configuration consumed by the Angular unit-test builder
 * (`@angular/build:unit-test` with `runnerConfig: true` in angular.json).
 *
 * - The default 5 second per-test timeout is too tight when the suite runs on a
 *   machine under load (parallel workers, other builds): TestBed-heavy specs that
 *   normally finish in ~2s can exceed it and flake. 20s keeps the assertion
 *   behavior identical while removing that source of noise. Hooks (out beforeEach
 *   chains) get 30s for the same reason.
 * - The worker cap trades a little wall-clock for stability: the suite is
 *   jsdom-heavy and every worker carries its own DOM + build, so 12 parallel
 *   workers exhaust RAM and thrash. 6 keeps the CPU busy without swapping to
 *   death; raise it only if the host has memory to spare.
 */
export default defineConfig({
  test: {
    testTimeout: 20_000,
    hookTimeout: 30_000,
    maxWorkers: 6,
  },
});
