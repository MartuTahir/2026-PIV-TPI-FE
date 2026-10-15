import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  changedLines,
  gitEnv,
  isAudited,
  isExempt,
  makeContext,
  runRules,
  staticValue,
  tagsIn,
  toPosix,
} from './scan.mjs';

const profile = { tokens: new Map(), components: new Map(), directives: new Map() };

test('audits feature html/css/ts but not specs or game scenes', () => {
  assert.ok(isAudited('src/app/features/courses/ui/a/a.component.html'));
  assert.ok(!isAudited('src/app/features/courses/ui/a/a.component.spec.ts'));
  assert.ok(!isAudited('src/app/features/roadmap/engine/scene.ts'));
  assert.ok(
    !isAudited('src/app/features/challenges/theoretical-challenges/ui/rosco-creator/x.css'),
  );
  assert.equal(toPosix('src\\app\\x.ts'), 'src/app/x.ts');
});

test('inline templates report the real file line', () => {
  const ts =
    'import x;\n@Component({\n  template: `\n    <p>a</p>\n    <generic-button variant="cyan">b</generic-button>\n  `,\n})\nclass A {}';
  const ctx = makeContext('src/app/a.component.ts', ts, profile);
  const [tag] = tagsIn(ctx, /^generic-button$/);
  assert.equal(ctx.lineOf(tag.index), 5);
  assert.equal(staticValue(tag.attrs.find(a => a.name === 'variant')), 'cyan');
  assert.equal(tag.inner, 'b');
});

test('bindings with ">" do not break tag parsing', () => {
  const html =
    '<generic-button (click)="n > 1 && go()" [variant]="\'ghost\'" iconOnly>x</generic-button>\n@if (n > 1) {\n<generic-badge appearance="solid" />\n}';
  const ctx = makeContext('src/app/a.component.html', html, profile);
  const [button] = tagsIn(ctx, /^generic-button$/);
  assert.equal(staticValue(button.attrs.find(a => a.name === 'variant')), 'ghost');
  assert.equal(button.attrs.find(a => a.name === 'iconOnly').value, null);
  const [badge] = tagsIn(ctx, /^generic-badge$/);
  assert.equal(ctx.lineOf(badge.index), 3);
});

test('ui-kit#N and ui-review: exempt the same and the next line', () => {
  const lines = ['a', '<!-- ui-review: legacy screen -->', 'b', 'c /* ui-kit#12 */'];
  assert.ok(isExempt(lines, 2));
  assert.ok(isExempt(lines, 3));
  assert.ok(isExempt(lines, 4));
  assert.ok(!isExempt(lines, 1));
});

test('runRules skips inactive rules and reports why', () => {
  const rules = [
    {
      id: 'UI-T1',
      title: 't1',
      severity: 'suggestion',
      applies: () => true,
      requires: () => 'sin tokens',
      check: () => [{ line: 1, used: 'x', fix: 'y' }],
    },
    {
      id: 'UI-T2',
      title: 't2',
      severity: 'suggestion',
      applies: () => true,
      check: () => [{ line: 1, used: 'x', fix: 'y' }],
    },
  ];
  const ctx = makeContext('src/app/a.css', 'a{}', profile);
  const result = runRules(rules, [ctx], profile);
  assert.deepEqual(result.inactive, [{ id: 'UI-T1', title: 't1', reason: 'sin tokens' }]);
  assert.deepEqual(
    result.findings.map(f => f.id),
    ['UI-T2'],
  );
});

test('changedLines: modified, renamed and untracked files, whatever the git config', () => {
  const root = mkdtempSync(join(tmpdir(), 'repo-'));
  // gitEnv(): inside a git hook GIT_DIR points at the real repo; without it these commands
  // would rewrite that repo's config and commit into its branch.
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', env: gitEnv() });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  git('config', 'core.autocrlf', 'false');
  // Settings some developers have: they must not change what the audit sees.
  git('config', 'color.diff', 'always');
  git('config', 'diff.noprefix', 'true');
  const app = join(root, 'src', 'app');
  mkdirSync(app, { recursive: true });
  writeFileSync(join(app, 'a.css'), 'a {}\nb {}\nc {}\n');
  writeFileSync(join(app, 'old.css'), 'x {}\ny {}\nz {}\nw {}\n');
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  git('switch', '-q', '-c', 'feature');
  writeFileSync(join(app, 'a.css'), 'a {}\nB {}\nc {}\nd {}\n');
  renameSync(join(app, 'old.css'), join(app, 'new.css'));
  writeFileSync(join(app, 'new.css'), 'x {}\ny {}\nz {}\nW {}\n');
  writeFileSync(join(app, 'café.css'), 'a {}\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'change');
  writeFileSync(join(app, 'fresh.css'), 'q {}\nr {}\n');
  writeFileSync(join(app, 'niño.css'), 'q {}\n');
  writeFileSync(join(root, 'notas-reunión.md'), 'not audited\n');

  const changed = changedLines(root, 'main');
  assert.deepEqual([...changed.get('src/app/a.css')], [2, 4]);
  assert.deepEqual([...changed.get('src/app/new.css')], [4]);
  assert.deepEqual([...changed.get('src/app/café.css')], [1]);
  assert.deepEqual([...changed.get('src/app/fresh.css')], [1, 2]);
  assert.deepEqual([...changed.get('src/app/niño.css')], [1]);
  assert.equal(changed.has('notas-reunión.md'), false);
});

test('changedLines explains a missing base', () => {
  const root = mkdtempSync(join(tmpdir(), 'repo-'));
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root, env: gitEnv() });
  assert.throws(
    () => changedLines(root, 'origin/nope'),
    /No encuentro la rama base "origin\/nope"/,
  );
});

test('changedLines reads the repo at root even when a git hook exported GIT_DIR', () => {
  const repo = () => {
    const dir = mkdtempSync(join(tmpdir(), 'repo-'));
    const git = (...args) =>
      execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: gitEnv() });
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 't@t');
    git('config', 'user.name', 't');
    mkdirSync(join(dir, 'src', 'app'), { recursive: true });
    writeFileSync(join(dir, 'src', 'app', 'a.css'), 'a {}\n');
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    return dir;
  };
  const root = repo();
  const decoy = repo();
  writeFileSync(join(root, 'src', 'app', 'b.css'), 'b {}\n');
  const saved = process.env.GIT_DIR;
  process.env.GIT_DIR = join(decoy, '.git');
  try {
    assert.deepEqual([...changedLines(root, 'main').keys()], ['src/app/b.css']);
  } finally {
    if (saved === undefined) delete process.env.GIT_DIR;
    else process.env.GIT_DIR = saved;
  }
});
