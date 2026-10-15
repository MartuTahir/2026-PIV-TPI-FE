import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { writeFakeKit } from './fixtures/fake-kit.mjs';
import { loadKitProfile } from './kit-profile.mjs';
import { RULES } from './rules.mjs';
import { makeContext, runRules } from './scan.mjs';

export const kit = (options = {}) =>
  loadKitProfile(writeFakeKit(mkdtempSync(join(tmpdir(), 'kit-')), options));

/** Findings of one rule on one file. */
export function audit(id, path, text, { profile = kit(), siblings } = {}) {
  const rule = RULES.find(r => r.id === id);
  const { findings, inactive } = runRules(
    [rule],
    [makeContext(path, text, profile, siblings)],
    profile,
  );
  return { findings, inactive };
}

const CSS = 'src/app/features/x/ui/a/a.component.css';

test('UI-001 literal radius suggests the kit radius tokens', () => {
  const { findings } = audit(
    'UI-001',
    CSS,
    '.a { border-radius: 12px; }\n.b { border-radius: 50%; }\n.c { border-radius: var(--radius-card); }',
  );
  assert.equal(findings.length, 1);
  assert.equal(findings[0].line, 1);
  assert.match(findings[0].fix, /--radius-card/);
});

test('UI-002 literal shadow', () => {
  const { findings } = audit(
    'UI-002',
    CSS,
    '.a { box-shadow: 0 1px 2px black; }\n.b { box-shadow: none; }',
  );
  assert.deepEqual(
    findings.map(f => f.line),
    [1],
  );
  assert.match(findings[0].fix, /--shadow-card/);
});

test('UI-003 literal spacing maps each length to the closest spacing token', () => {
  const { findings } = audit(
    'UI-003',
    CSS,
    '.a {\n  padding: 12px 1rem;\n  margin: 0 auto;\n  gap: var(--space-2);\n}',
  );
  assert.equal(findings.length, 1);
  assert.equal(findings[0].line, 2);
  assert.equal(findings[0].fix, 'padding: var(--space-3) var(--space-4)');
});

test('UI-003 is inactive when the kit has no spacing tokens', () => {
  const { findings, inactive } = audit('UI-003', CSS, '.a { padding: 12px; }', {
    profile: kit({ tokens: ':root{--radius-card: 4px}' }),
  });
  assert.equal(findings.length, 0);
  assert.equal(inactive[0].id, 'UI-003');
});

test('UI-004 ::ng-deep', () => {
  assert.equal(audit('UI-004', CSS, ':host ::ng-deep .x { color: red; }').findings.length, 1);
});

test('UI-005 outline none only without a focus-visible style', () => {
  assert.equal(audit('UI-005', CSS, 'a { outline: none; }').findings.length, 1);
  assert.equal(
    audit('UI-005', CSS, 'a { outline: none; }\na:focus-visible { outline: 2px solid; }').findings
      .length,
    0,
  );
});

test('UI-006 animation without reduced motion, once per file', () => {
  const css = '@keyframes spin { to { rotate: 1turn; } }\n.a { animation: spin 1s; }';
  assert.equal(audit('UI-006', CSS, css).findings.length, 1);
  assert.equal(
    audit(
      'UI-006',
      CSS,
      `${css}\n@media (prefers-reduced-motion: reduce) { .a { animation: none; } }`,
    ).findings.length,
    0,
  );
});

test('a ui-review: comment silences a finding', () => {
  assert.equal(
    audit('UI-004', CSS, '/* ui-review: third-party widget */\n:host ::ng-deep .x {}').findings
      .length,
    0,
  );
});
