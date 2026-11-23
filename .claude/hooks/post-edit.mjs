#!/usr/bin/env node
/**
 * PostToolUse (Edit/Write): lint the edited file right away and feed errors back to the agent
 * (exit code 2 + stderr) so it fixes them in the same turn.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const file = input.tool_input?.file_path;
if (!file) process.exit(0);

const rel = relative(process.cwd(), file).replaceAll('\\', '/');
if (!rel.startsWith('src/') || !/\.(ts|html|css|scss)$/.test(rel)) process.exit(0);

const result = spawnSync('node', ['scripts/harness/check-fast.mjs', rel], {
  encoding: 'utf8',
  shell: false,
});

if (result.status !== 0) {
  process.stderr.write(
    `Harness check failed for ${rel}. Fix before continuing:\n${result.stdout}${result.stderr}`,
  );
  process.exit(2);
}
process.exit(0);
