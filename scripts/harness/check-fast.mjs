#!/usr/bin/env node
/**
 * Fast local gate: runs ESLint, Stylelint and Prettier only on the files that changed.
 *
 * Usage:
 *   node scripts/harness/check-fast.mjs            # staged + unstaged + untracked files
 *   node scripts/harness/check-fast.mjs --staged   # only staged files (pre-commit)
 *   node scripts/harness/check-fast.mjs a.ts b.css # explicit files (editor hooks)
 *
 * It is the first line of defence; CI runs the full `npm run verify` as the last one.
 * ESLint errors block; warnings do not, the same as `lint:all`, so existing warnings in a file
 * never block whoever touches it.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const args = process.argv.slice(2);
const stagedOnly = args.includes('--staged');
const explicit = args.filter(arg => !arg.startsWith('--'));

function git(...gitArgs) {
  return execFileSync('git', gitArgs, { encoding: 'utf8' })
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
}

function changedFiles() {
  if (explicit.length > 0) return explicit;
  if (stagedOnly) return git('diff', '--cached', '--name-only', '--diff-filter=ACMR');
  return [
    ...new Set([
      ...git('diff', '--name-only', '--diff-filter=ACMR', 'HEAD'),
      ...git('ls-files', '--others', '--exclude-standard'),
    ]),
  ];
}

const files = changedFiles()
  .map(file => file.replaceAll('\\', '/'))
  .filter(file => existsSync(file) && file.startsWith('src/'));

const scriptFiles = files.filter(file => /\.(ts|html)$/.test(file));
const styleFiles = files.filter(file => /\.(css|scss)$/.test(file));
const formatFiles = files.filter(file => /\.(ts|html|css|scss|json|md)$/.test(file));

const CHUNK_SIZE = 40;
function chunk(array, size) {
  const result = [];
  for (let i = 0; i < array.length; i += size) {
    result.push(array.slice(i, i + size));
  }
  return result;
}

const steps = [
  scriptFiles.length > 0 && {
    label: 'eslint',
    command: 'eslint',
    baseArgs: [],
    files: scriptFiles,
  },
  styleFiles.length > 0 && {
    label: 'stylelint',
    command: 'stylelint',
    baseArgs: [],
    files: styleFiles,
  },
  formatFiles.length > 0 && {
    label: 'prettier',
    command: 'prettier',
    baseArgs: ['--check'],
    files: formatFiles,
  },
  scriptFiles.length > 0 && {
    label: 'ui-kit',
    command: 'node:scripts/harness/check-ui-kit-usage.mjs',
    baseArgs: [],
    files: scriptFiles,
  },
  styleFiles.length > 0 && {
    label: 'tokens',
    command: 'node:scripts/harness/check-tokens.mjs',
    baseArgs: [],
    files: styleFiles,
  },
].filter(Boolean);

if (steps.length === 0) {
  console.log('[check:fast] No changed source files to check.');
  process.exit(0);
}

let failed = false;
for (const step of steps) {
  console.log(`[check:fast] ${step.label} (${step.files.length} file(s))`);
  const chunks = chunk(step.files, CHUNK_SIZE);
  for (const fileChunk of chunks) {
    const isNode = step.command.startsWith('node:');
    const result = isNode
      ? spawnSync('node', [step.command.slice(5), ...step.baseArgs, ...fileChunk], {
          stdio: 'inherit',
        })
      : spawnSync('npx', ['--no-install', step.command, ...step.baseArgs, ...fileChunk], {
          stdio: 'inherit',
          shell: process.platform === 'win32',
        });
    if (result.status !== 0) {
      failed = true;
    }
  }
}

if (failed) {
  console.error('\n[check:fast] FAILED. Fix the errors above (do not bypass the hooks).');
  process.exit(1);
}
console.log('[check:fast] OK');
