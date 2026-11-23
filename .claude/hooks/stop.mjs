#!/usr/bin/env node
/**
 * Stop hook: the agent cannot declare the task done while changed files fail the fast gate.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
// Avoid an infinite loop: if we already blocked once this turn, let the agent report the failure.
if (input.stop_hook_active) process.exit(0);

const result = spawnSync('node', ['scripts/harness/check-fast.mjs'], { encoding: 'utf8' });
if (result.status !== 0) {
  process.stderr.write(
    `Cannot finish: the fast gate fails on your changes. Fix them (no bypass unless the user asked):\n${result.stdout}${result.stderr}`,
  );
  process.exit(2);
}
process.exit(0);
