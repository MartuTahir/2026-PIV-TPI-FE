#!/usr/bin/env node
/**
 * Runs the ui-review and harness specs. It lists the files itself instead of passing a glob to
 * `node --test`, which only expands globs from Node 21: this works on any supported Node.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const specs = ['docs/skills/ui-review/scripts', 'scripts/harness'].flatMap(dir =>
  readdirSync(dir)
    .filter(file => file.endsWith('.spec.mjs'))
    .map(file => join(dir, file)),
);
const run = spawnSync(process.execPath, ['--test', ...specs], { stdio: 'inherit' });
process.exitCode = run.status ?? 1;
