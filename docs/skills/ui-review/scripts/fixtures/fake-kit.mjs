/** A tiny stand-in for node_modules/@2026-p4-fe/ui, so tests never depend on the installed kit. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const INPUT = name => `"${name}": { "alias": "${name}"; "required": false; "isSignal": true; }`;
const cmp = (cls, selector, inputs = [], members = '') =>
  `declare class ${cls} {\n${members}    static ɵcmp: _angular_core.ɵɵComponentDeclaration<${cls}, "${selector}", never, { ${inputs.map(INPUT).join('; ')}${inputs.length ? ';' : ''} }, {}, never, never, true, never>;\n}\n`;

export const FAKE_TOKENS =
  ':root { --space-1: 0.25rem; --space-2: 0.5rem; --space-3: 0.75rem; --space-4: 1rem; ' +
  '--radius-card: 14px; --radius-control: 8px; --shadow-card: 0 2px 0 #000; --tpi-text: #111; }\n';

export const FAKE_DTS = [
  "type Tone = 'primary' | 'danger';",
  '/** @deprecated Colour names used before 0.5.0. Use the `Tone` names instead. */',
  "type LegacyTone = 'cyan' | 'red';",
  "type CurrentButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';",
  '/** @deprecated Variant names used before 0.5.0 (`cyan`, `green`). */',
  "type LegacyButtonVariant = 'cyan' | 'green';",
  'type ButtonVariant = CurrentButtonVariant | LegacyButtonVariant;',
  '/** @deprecated `solid` was renamed to `soft`; it is still accepted and rendered as `soft`. */',
  "type BadgeAppearance = 'soft' | 'outline' | 'solid';",
  cmp(
    'GenericButton',
    'generic-button',
    ['variant', 'size', 'iconOnly', 'ariaLabel'],
    '    readonly variant: _angular_core.InputSignalWithTransform<CurrentButtonVariant, ButtonVariant>;\n' +
      '    readonly size: _angular_core.InputSignal<"sm" | "md" | "lg">;\n' +
      '    readonly iconOnly: _angular_core.InputSignal<boolean>;\n' +
      '    readonly ariaLabel: _angular_core.InputSignal<string>;\n',
  ),
  'declare class GenericButtonStyle {\n    readonly variant: _angular_core.InputSignalWithTransform<CurrentButtonVariant, ButtonVariant>;\n    static ɵdir: _angular_core.ɵɵDirectiveDeclaration<GenericButtonStyle, "a[genericButton], button[genericButton]", never, { "variant": { "alias": "variant"; "required": false; "isSignal": true; }; }, {}, never, never, true, never>;\n}\n',
  cmp(
    'GenericBadge',
    'generic-badge',
    ['appearance'],
    '    readonly appearance: _angular_core.InputSignal<BadgeAppearance>;\n',
  ),
  cmp(
    'GenericCallout',
    'generic-callout',
    ['tone'],
    '    readonly tone: _angular_core.InputSignal<Tone | _2026_p4_fe_ui.LegacyTone>;\n',
  ),
  cmp(
    'GenericModal',
    'generic-modal',
    ['open', 'title', 'tone', 'size'],
    '    readonly open: _angular_core.ModelSignal<boolean>;\n' +
      '    readonly title: _angular_core.InputSignal<string>;\n' +
      '    /** @deprecated No longer has any effect. */\n' +
      '    readonly tone: _angular_core.InputSignal<"primary" | "danger">;\n' +
      '    readonly size: _angular_core.InputSignal<"sm" | "md" | "lg" | "xl">;\n',
  ),
  cmp(
    'GenericDrawer',
    'generic-drawer',
    ['title'],
    '    readonly title: _angular_core.InputSignal<string>;\n',
  ),
  cmp(
    'GenericInput',
    'generic-input',
    ['label', 'value'],
    '    readonly label: _angular_core.InputSignal<string>;\n' +
      '    readonly value: _angular_core.ModelSignal<string>;\n',
  ),
  cmp(
    'GenericTable',
    'generic-table',
    ['caption', 'actions'],
    '    readonly caption: _angular_core.InputSignal<string>;\n' +
      '    readonly actions: _angular_core.InputSignal<unknown[]>;\n',
  ),
  cmp(
    'GenericSpinner',
    'generic-spinner',
    ['size'],
    '    readonly size: _angular_core.InputSignal<"sm" | "md" | "lg">;\n',
  ),
  ...[
    ['GenericPagination', 'generic-pagination'],
    ['GenericSkeleton', 'generic-skeleton'],
    ['GenericEmptyState', 'generic-empty-state'],
    ['GenericViewToggle', 'generic-view-toggle'],
    ['GenericIcon', 'generic-icon'],
    ['GenericAvatar', 'generic-avatar'],
    ['GenericTooltip', 'generic-tooltip'],
    ['GenericProgress', 'generic-progress'],
    ['GenericStepper', 'generic-stepper'],
    ['GenericDisclosure', 'generic-disclosure'],
    ['GenericBackLink', 'generic-back-link'],
    ['GenericTimeField', 'generic-time-field'],
    ['GenericDateTimeField', 'generic-date-time-field'],
  ].map(([cls, sel]) => cmp(cls, sel)),
].join('\n');

/**
 * Writes the fake kit into `dir`; `extraDts` is appended to the .d.ts, `tokens` replaces the CSS and
 * `editDts` rewrites the base .d.ts (to simulate a kit release that renames or drops something).
 */
export function writeFakeKit(
  dir,
  { extraDts = '', tokens = FAKE_TOKENS, editDts = dts => dts } = {},
) {
  mkdirSync(join(dir, 'theme'), { recursive: true });
  mkdirSync(join(dir, 'types'), { recursive: true });
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ name: '@2026-p4-fe/ui', version: '9.1.0' }),
  );
  writeFileSync(join(dir, 'theme.css'), '');
  writeFileSync(join(dir, 'kit.css'), '');
  writeFileSync(join(dir, 'theme', 'tokens.css'), tokens);
  writeFileSync(join(dir, 'types', '2026-p4-fe-ui.d.ts'), `${editDts(FAKE_DTS)}\n${extraDts}\n`);
  return dir;
}
