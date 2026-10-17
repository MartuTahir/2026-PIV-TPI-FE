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

const steps = [
  scriptFiles.length > 0 && ['eslint', ['eslint', ...scriptFiles]],
  styleFiles.length > 0 && ['stylelint', ['stylelint', ...styleFiles]],
  formatFiles.length > 0 && ['prettier', ['prettier', '--check', ...formatFiles]],
  scriptFiles.length > 0 && [
    'ui-kit',
    ['node:scripts/harness/check-ui-kit-usage.mjs', ...scriptFiles],
  ],
  styleFiles.length > 0 && ['tokens', ['node:scripts/harness/check-tokens.mjs', ...styleFiles]],
].filter(Boolean);

if (steps.length === 0) {
  console.log('[check:fast] No changed source files to check.');
  process.exit(0);
}

const NPX_BATCH_SIZE = 40;

let failed = false;
for (const [label, npxArgs] of steps) {
  console.log(`[check:fast] ${label} (${npxArgs.length - 1} file(s))`);
  const [command, ...rest] = npxArgs;
  if (command.startsWith('node:')) {
    // Same reason as the npx branch below: a large merge can pass enough files to
    // overflow the OS argv limit even without going through a shell (plain `node`
    // hits it too, just at a higher count - 484 files from a 298-commit merge did).
    const script = command.slice(5);
    for (let i = 0; i < rest.length; i += NPX_BATCH_SIZE) {
      const batch = rest.slice(i, i + NPX_BATCH_SIZE);
      const result = spawnSync('node', [script, ...batch], { stdio: 'inherit' });
      if (result.status !== 0) failed = true;
    }
    continue;
  }
  // On Windows npx runs through cmd.exe, whose command line caps at ~8 KB: a merge that
  // stages a hundred files overflows it, so the files go in batches.
  const flags = rest.filter(arg => arg.startsWith('-'));
  const targets = rest.filter(arg => !arg.startsWith('-'));
  for (let i = 0; i < targets.length; i += NPX_BATCH_SIZE) {
    const batch = targets.slice(i, i + NPX_BATCH_SIZE);
    const result = spawnSync('npx', ['--no-install', command, ...flags, ...batch], {
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    if (result.status !== 0) failed = true;
  }
}

if (failed) {
  console.error('\n[check:fast] FAILED. Fix the errors above (do not bypass the hooks).');
  process.exit(1);
}
console.log('[check:fast] OK');
