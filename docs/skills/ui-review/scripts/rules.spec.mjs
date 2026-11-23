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

const HTML = 'src/app/features/x/ui/a/a.component.html';
const TS = 'src/app/features/x/ui/a/a.component.ts';
const lines = r => r.findings.map(f => f.line);

test('UI-010 styles in the component .ts', () => {
  assert.deepEqual(lines(audit('UI-010', TS, '@Component({\n  styles: [`a{}`],\n})')), [2]);
});

test('UI-011 inline style attribute, not [style.x] bindings', () => {
  assert.deepEqual(
    lines(audit('UI-011', HTML, '<p style="color: red">a</p>\n<p [style.width.px]="w">b</p>')),
    [1],
  );
});

test('UI-020 deprecated values come from the kit, with its note as the fix', () => {
  const r = audit(
    'UI-020',
    HTML,
    '<generic-button variant="cyan">a</generic-button>\n<generic-badge [appearance]="\'solid\'" />\n<generic-badge appearance="soft" />',
  );
  assert.deepEqual(lines(r), [1, 2]);
  assert.match(r.findings[1].fix, /renamed to `soft`/);
});

test('UI-021 deprecated inputs', () => {
  assert.deepEqual(lines(audit('UI-021', HTML, '<generic-modal title="t" tone="danger" />')), [1]);
});

test('UI-022 values the component does not have', () => {
  const r = audit(
    'UI-022',
    HTML,
    '<generic-button size="xl">a</generic-button>\n<generic-button size="sm">b</generic-button>\n<generic-button [size]="s">c</generic-button>',
  );
  assert.deepEqual(lines(r), [1]);
  assert.match(r.findings[0].fix, /sm, md, lg/);
});

test('UI-030 [loading] only when the kit button has no loading input', () => {
  assert.equal(
    audit('UI-030', HTML, '<generic-button [loading]="saving()">a</generic-button>').findings
      .length,
    1,
  );
});

test('UI-031 generic-button used to navigate', () => {
  const r = audit(
    'UI-031',
    HTML,
    '<generic-button routerLink="/a">a</generic-button>\n<a href="/b"><generic-button>b</generic-button></a>',
  );
  assert.deepEqual(lines(r), [1, 2]);
});

test('UI-032 icon-only button without a name', () => {
  const r = audit(
    'UI-032',
    HTML,
    '<generic-button iconOnly>x</generic-button>\n<generic-button iconOnly [ariaLabel]="l">y</generic-button>',
  );
  assert.deepEqual(lines(r), [1]);
});

test('UI-033 hand-written tpi-btn', () => {
  assert.deepEqual(lines(audit('UI-033', HTML, '<a class="tpi-btn primary" href="/">a</a>')), [1]);
});

test('UI-034 danger on a non-destructive label', () => {
  const html =
    '<generic-button variant="danger">{{ \'common.save\' | t }}</generic-button>\n<generic-button variant="danger">Eliminar curso</generic-button>';
  const r = audit('UI-034', HTML, html);
  assert.deepEqual(lines(r), [1]);
  assert.equal(r.findings[0].severity, 'review');
});

test('UI-035 more than one primary button in a template', () => {
  const html =
    '<generic-button>a</generic-button>\n<generic-button variant="secondary">b</generic-button>\n<generic-button variant="primary">c</generic-button>';
  assert.deepEqual(lines(audit('UI-035', HTML, html)), [3]);
});

test('UI-040 field without a label', () => {
  const r = audit(
    'UI-040',
    HTML,
    '<generic-input [(value)]="v" />\n<generic-input label="Nombre" />\n<generic-input [attr.aria-label]="l" />',
  );
  assert.deepEqual(lines(r), [1]);
});

test('UI-041 modal or drawer without a title', () => {
  assert.deepEqual(
    lines(
      audit(
        'UI-041',
        HTML,
        '<generic-modal [(open)]="o">x</generic-modal>\n<generic-drawer [title]="t">y</generic-drawer>',
      ),
    ),
    [1],
  );
});

test('UI-042 table without a caption', () => {
  assert.deepEqual(lines(audit('UI-042', HTML, '<generic-table [rows]="r" />')), [1]);
});

test('UI-043 column filters in the table', () => {
  assert.deepEqual(
    lines(audit('UI-043', TS, 'cols = [\n  { key: "a", filterable: true },\n];')),
    [2],
  );
});

test('UI-044 hand-made actions column', () => {
  assert.deepEqual(
    lines(audit('UI-044', HTML, '<ng-template genericTableCell="actions" let-row>x</ng-template>')),
    [1],
  );
});

test('UI-045 native time fields point to the kit field', () => {
  const r = audit(
    'UI-045',
    HTML,
    '<input type="time" />\n<input type="datetime-local" />\n<input type="text" />',
  );
  assert.deepEqual(lines(r), [1, 2]);
  assert.match(r.findings[1].fix, /generic-date-time-field/);
});

test('UI-046 big modals are flagged for review', () => {
  const html =
    '<generic-modal title="t" size="lg">x</generic-modal>\n<generic-modal title="t">\n<generic-input label="a" /><generic-input label="b" /><generic-input label="c" /><generic-input label="d" />\n</generic-modal>\n<generic-modal title="t" size="sm">ok</generic-modal>';
  const r = audit('UI-046', HTML, html);
  assert.deepEqual(lines(r), [1, 2]);
  assert.equal(r.findings[0].severity, 'review');
});

const PAGE = 'src/app/features/x/pages/list-page/list-page.component.ts';

test('UI-050 to UI-058 hand-made patterns', () => {
  assert.deepEqual(
    lines(
      audit(
        'UI-050',
        HTML,
        '<nav class="pagination-bar">x</nav>\n<generic-pagination class="pagination" />',
      ),
    ),
    [1],
  );
  assert.deepEqual(lines(audit('UI-051', HTML, '<a routerLink="..">← Volver</a>')), [1]);
  assert.deepEqual(lines(audit('UI-052', HTML, '<details><summary>a</summary></details>')), [1]);
  assert.deepEqual(
    lines(audit('UI-053', HTML, '<div role="progressbar"></div>\n<div [style.width.%]="p"></div>')),
    [1, 2],
  );
  assert.deepEqual(lines(audit('UI-054', HTML, '<ol class="stepper">x</ol>')), [1]);
  assert.deepEqual(lines(audit('UI-055', TS, 'const i = name.charAt(0);')), [1]);
  assert.deepEqual(lines(audit('UI-056', HTML, '<svg viewBox="0 0 1 1"></svg>')), [1]);
  assert.deepEqual(lines(audit('UI-057', HTML, '<span>✓</span>\n<span>✓ Listo</span>')), [1]);
  assert.deepEqual(
    lines(audit('UI-058', HTML, '<span title="Ayuda">?</span>\n<generic-modal title="t" />')),
    [1],
  );
});

test('UI-059 browser dialogs, not methods named confirm', () => {
  const ts =
    "remove() {\n  if (!confirm('¿Seguro?')) return;\n}\nconfirm(): void {}\nthis.confirm();";
  assert.deepEqual(lines(audit('UI-059', TS, ts)), [2]);
});

test('UI-060 page-level spinner', () => {
  assert.deepEqual(
    lines(audit('UI-060', HTML, '<generic-spinner />\n<generic-spinner size="sm" />')),
    [1],
  );
});

test('UI-070 to UI-072 list pages without toggle, centered block or states', () => {
  const siblings = {
    html: '<generic-table [rows]="r" caption="c" />',
    css: ':host { display: block; }',
  };
  assert.equal(audit('UI-070', PAGE, '@Component({})', { siblings }).findings.length, 1);
  assert.equal(audit('UI-071', PAGE, '@Component({})', { siblings }).findings.length, 1);
  assert.equal(audit('UI-072', PAGE, '@Component({})', { siblings }).findings.length, 1);
  const good = {
    html: '<generic-view-toggle /><generic-skeleton /><generic-empty-state /><generic-table caption="c" />',
    css: '.page { max-width: 75rem; margin-inline: auto; }',
  };
  for (const id of ['UI-070', 'UI-071', 'UI-072']) {
    assert.equal(audit(id, PAGE, '@Component({})', { siblings: good }).findings.length, 0, id);
  }
});

test('UI-073 items per page outside 10 / 12 / 20', () => {
  assert.deepEqual(
    lines(
      audit(
        'UI-073',
        HTML,
        '<generic-pagination [pageSizeOptions]="[12, 24, 48]" />\n<generic-pagination [pageSizeOptions]="[10, 20]" />',
      ),
    ),
    [1],
  );
});

test('UI-080 literal text in templates', () => {
  const html = "<p>Hola mundo</p>\n<p>{{ 'a.b' | t }}</p>\n@if (x) {\n<span>·</span>\n}";
  assert.deepEqual(lines(audit('UI-080', HTML, html)), [1]);
});

test('UI-081 literal accessible names', () => {
  const html =
    '<img alt="Logo de la app" src="a.png" />\n<generic-input label="Nombre" />\n<generic-input [label]="\'a\' | t" />\n<img alt="" src="b.png" />';
  assert.deepEqual(lines(audit('UI-081', HTML, html)), [1, 2]);
});

test('calibration: a wrapper around generic-pagination is not hand-made pagination', () => {
  const html = '<div class="table-pagination">\n  <generic-pagination [page]="p" />\n</div>';
  assert.equal(audit('UI-050', HTML, html).findings.length, 0);
});

test('calibration: control flow and bindings with ">" are not fixed text', () => {
  const html =
    "<p>{{ 'a' | t }}</p>\n@if (total() > pageSize()) {\n<generic-button (click)=\"n > 1 && go()\">{{ 'b' | t }}</generic-button>\n}";
  assert.equal(audit('UI-080', HTML, html).findings.length, 0);
});

test('calibration: format placeholders are not fixed copy', () => {
  const html =
    '<generic-input placeholder="FFFFFF" />\n<generic-input placeholder="https://..." />';
  assert.equal(audit('UI-081', HTML, html).findings.length, 0);
});

test('calibration: rejecting is destructive', () => {
  const html =
    '<generic-button variant="danger">{{ \'courses.enrollments.reject\' | t }}</generic-button>';
  assert.equal(audit('UI-034', HTML, html).findings.length, 0);
});

test('calibration: an icon character is reported on its own line', () => {
  const html = '<button\n  (click)="x()"\n>\n  ✕\n</button>';
  assert.deepEqual(lines(audit('UI-057', HTML, html)), [4]);
});

test('calibration: a nested hand-made pager is reported once', () => {
  const html =
    '<nav class="pagination-bar">\n  <ul class="pagination-list">\n    <li class="pagination-item">1</li>\n  </ul>\n</nav>';
  assert.deepEqual(lines(audit('UI-050', HTML, html)), [1]);
});

const FIELD_DTS =
  'declare class GenericSwitch {\n    readonly label: _angular_core.InputSignal<string>;\n    readonly checked: _angular_core.ModelSignal<boolean>;\n' +
  '    static ɵcmp: _angular_core.ɵɵComponentDeclaration<GenericSwitch, "generic-switch", never, { "label": { "alias": "label"; "required": false; "isSignal": true; }; "checked": { "alias": "checked"; "required": false; "isSignal": true; }; }, {}, never, never, true, never>;\n}\n' +
  'declare class GenericHint {\n    readonly label: _angular_core.InputSignal<string>;\n' +
  '    static ɵcmp: _angular_core.ɵɵComponentDeclaration<GenericHint, "generic-hint", never, { "label": { "alias": "label"; "required": false; "isSignal": true; }; }, {}, never, never, true, never>;\n}\n';

test('review: a field the kit adds later needs a label with no rule edit', () => {
  const profile = kit({ extraDts: FIELD_DTS });
  const html = '<generic-switch [(checked)]="on" />\n<generic-hint />';
  assert.deepEqual(lines(audit('UI-040', HTML, html, { profile })), [1]);
});

test('review: deprecated and unknown values are checked on kit directives too', () => {
  const html =
    '<a genericButton variant="cyan" href="/">a</a>\n<button genericButton variant="nope">b</button>';
  assert.deepEqual(lines(audit('UI-020', HTML, html)), [1]);
  assert.deepEqual(lines(audit('UI-022', HTML, html)), [2]);
});

test('review: a rule built on a kit value turns inactive when the kit drops that value', () => {
  const profile = kit({ editDts: dts => dts.replace("| 'danger' | 'ghost'", "| 'ghost'") });
  const { findings, inactive } = audit(
    'UI-034',
    HTML,
    '<generic-button variant="danger">x</generic-button>',
    { profile },
  );
  assert.equal(findings.length, 0);
  assert.equal(inactive[0].id, 'UI-034');
});

test('follow-up: a comment does not switch off UI-005 or UI-006', () => {
  const css =
    '/* see :focus-visible and prefers-reduced-motion later */\na { outline: none; animation: spin 1s; }';
  assert.equal(audit('UI-005', CSS, css).findings.length, 1);
  assert.equal(audit('UI-006', CSS, css).findings.length, 1);
});

test('follow-up: UI-033 and UI-045 read past a ">" inside an attribute', () => {
  assert.deepEqual(
    lines(audit('UI-045', HTML, '<input (change)="n > 1 && go()" type="time" />')),
    [1],
  );
  assert.deepEqual(
    lines(audit('UI-033', HTML, '<a [x]="a > b" class="tpi-btn" href="/">a</a>')),
    [1],
  );
});
