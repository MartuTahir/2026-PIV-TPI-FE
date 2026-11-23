import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { harnessDebt, harnessRegressions, parseHarnessOutput } from './harness.mjs';

test('reads the frozen debt of the audited files from both baselines', () => {
  const root = mkdtempSync(join(tmpdir(), 'h-'));
  mkdirSync(join(root, '.harness'));
  writeFileSync(
    join(root, '.harness', 'tokens-baseline.json'),
    JSON.stringify({ 'src/a.css': { color: 3, 'font-size': 0 }, 'src/z.css': { color: 9 } }),
  );
  writeFileSync(
    join(root, '.harness', 'ui-kit-baseline.json'),
    JSON.stringify({ 'src/a.html': { button: 2 } }),
  );
  assert.deepEqual(harnessDebt(root, ['src/a.css', 'src/a.html']), [
    { file: 'src/a.css', check: 'tokens', category: 'color', count: 3 },
    { file: 'src/a.html', check: 'ui-kit', category: 'button', count: 2 },
  ]);
});

test('parses the detail lines both harness checks print', () => {
  const tokens =
    '\n[check:tokens] New design-token violations (baseline exceeded):\n\n  src/a.css  color: 2 (allowed 1)\n      src/a.css:4 [color] color: #fff\n';
  const uiKit =
    '  src/b.html  <button>: 1 (allowed 0)\n      src/b.html:7 <button> -> use GenericButton\n';
  assert.deepEqual(parseHarnessOutput('tokens', tokens), [
    {
      file: 'src/a.css',
      line: 4,
      check: 'tokens',
      category: 'color',
      detail: '[color] color: #fff',
    },
  ]);
  assert.deepEqual(parseHarnessOutput('ui-kit', uiKit), [
    {
      file: 'src/b.html',
      line: 7,
      check: 'ui-kit',
      category: 'button',
      detail: '<button> -> use GenericButton',
    },
  ]);
});

/** A repo with both harness scripts present (their content is never run: spawn is faked). */
function repoWithHarness() {
  const root = mkdtempSync(join(tmpdir(), 'h-'));
  mkdirSync(join(root, 'scripts', 'harness'), { recursive: true });
  writeFileSync(join(root, 'scripts', 'harness', 'check-tokens.mjs'), '');
  writeFileSync(join(root, 'scripts', 'harness', 'check-ui-kit-usage.mjs'), '');
  return root;
}

test('runs the harness in chunks so a big folder fits the Windows command line', () => {
  const calls = [];
  const spawn = (_node, args) => {
    calls.push(args.length - 1);
    return { stdout: '', stderr: '' };
  };
  const files = Array.from({ length: 450 }, (_, i) => `src/app/f${i}.html`);
  harnessRegressions(repoWithHarness(), files, { spawn, chunk: 200 });
  assert.deepEqual(calls, [200, 200, 50]);
});

test('a harness run that could not start is reported, not read as "no violations"', () => {
  const errors = [];
  const spawn = () => ({ error: new Error('spawn ENAMETOOLONG') });
  const found = harnessRegressions(repoWithHarness(), ['src/app/a.css'], {
    spawn,
    onError: message => errors.push(message),
  });
  assert.deepEqual(found, []);
  assert.match(errors[0], /ENAMETOOLONG/);
});

test('a harness run that crashed is reported, not read as "no violations"', () => {
  const errors = [];
  const spawn = () => ({ status: 1, stdout: '', stderr: 'TypeError: boom' });
  harnessRegressions(repoWithHarness(), ['src/app/a.css'], {
    spawn,
    onError: message => errors.push(message),
  });
  assert.match(errors[0] ?? '', /TypeError: boom/);
});
