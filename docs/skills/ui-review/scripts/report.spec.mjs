import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { planPrs, renderModuleReport, renderPrComment } from './report.mjs';

const finding = (file, line, id = 'UI-003', severity = 'suggestion') => ({
  id,
  title: 'Espaciado escrito a mano',
  severity,
  file,
  line,
  used: 'padding: 12px',
  fix: 'padding: var(--space-3)',
});

test('module report: header, tables, human checklist and next PRs', () => {
  const md = renderModuleReport({
    target: 'courses',
    version: '0.8.0',
    outdated: false,
    date: '2026-10-15',
    result: {
      findings: [
        finding('src/a.css', 2),
        finding('src/a.css', 5),
        finding('src/b.html', 1, 'UI-035', 'review'),
      ],
      inactive: [
        {
          id: 'UI-045',
          title: 'Campo de hora nativo',
          reason: 'el kit instalado no trae campos de hora',
        },
      ],
    },
    debt: [{ file: 'src/a.css', check: 'tokens', category: 'color', count: 4 }],
    regressions: [],
  });
  assert.match(md, /^# Auditoría de UI: courses/);
  assert.match(md, /kit `@2026-p4-fe\/ui` 0\.8\.0/);
  assert.match(md, /UI-045.*inactiva/);
  assert.match(
    md,
    /\| UI-003 \| Espaciado escrito a mano \| `padding: 12px` \| `padding: var\(--space-3\)` \| 2 \|/,
  );
  assert.match(md, /## Revisión humana/);
  assert.match(md, /- \[ \] H-01/);
  assert.match(md, /## Siguientes PRs/);
});

test('an old installed kit is called out first', () => {
  const md = renderModuleReport({
    target: 'x',
    version: '0.7.1',
    outdated: true,
    date: 'd',
    result: { findings: [], inactive: [] },
    debt: [],
    regressions: [],
  });
  assert.match(md, /npm install/);
});

test('PR comment starts with the marker and counts older findings apart', () => {
  const md = renderPrComment({
    version: '0.8.0',
    outdated: false,
    result: { findings: [finding('src/a.css', 2)], inactive: [] },
    regressions: [],
    olderCount: 7,
  });
  assert.ok(md.startsWith('<!-- ui-review -->'));
  assert.match(md, /7 hallazgos en líneas que este PR no tocó/);
});

test('next PRs group the worst files first', () => {
  const findings = [
    finding('a', 1),
    finding('a', 2),
    finding('a', 3),
    finding('b', 1),
    finding('c', 1),
  ];
  assert.deepEqual(
    planPrs(findings, [{ file: 'b', check: 'tokens', category: 'color', count: 5 }])[0].files[0],
    'b',
  );
});

test('CLI without a kit explains how to fix it and exits 0', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'cli-'));
  const run = spawnSync(process.execPath, [join(import.meta.dirname, 'ui-review.mjs'), 'courses'], {
    cwd,
    encoding: 'utf8',
  });
  assert.equal(run.status, 0);
  assert.match(`${run.stdout}${run.stderr}`, /npm install/);
  assert.ok(!/at .*\.mjs:\d+/.test(run.stderr), 'no stack trace');
});
