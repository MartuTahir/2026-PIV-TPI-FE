import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { writeFakeKit } from './fixtures/fake-kit.mjs';
import {
  closestToken,
  hasComponent,
  hasDirective,
  isOlderThanDeclared,
  loadKitProfile,
  tokensOf,
  toPx,
} from './kit-profile.mjs';

const fake = (options = {}) =>
  loadKitProfile(writeFakeKit(mkdtempSync(join(tmpdir(), 'kit-')), options));

test('reads version, tokens, components and directives', () => {
  const profile = fake();
  assert.equal(profile.version, '9.1.0');
  assert.equal(profile.tokens.get('--space-4'), '1rem');
  assert.ok(hasComponent(profile, 'generic-button'));
  assert.ok(hasDirective(profile, 'genericButton'));
  assert.deepEqual(tokensOf(profile, 'space'), [
    '--space-1',
    '--space-2',
    '--space-3',
    '--space-4',
  ]);
});

test('resolves allowed values through aliases and transforms', () => {
  const variant = fake().components.get('generic-button').inputs.get('variant');
  assert.deepEqual(variant.values, ['primary', 'secondary', 'danger', 'ghost', 'cyan', 'green']);
  assert.equal(fake().components.get('generic-button').inputs.get('ariaLabel').values, null);
});

test('marks deprecated values from @deprecated aliases', () => {
  const profile = fake();
  const variant = profile.components.get('generic-button').inputs.get('variant');
  assert.deepEqual([...variant.deprecatedValues.keys()], ['cyan', 'green']);
  const tone = profile.components.get('generic-callout').inputs.get('tone');
  assert.deepEqual([...tone.deprecatedValues.keys()], ['cyan', 'red']);
});

test('a note naming old and new value deprecates only the old one', () => {
  const appearance = fake().components.get('generic-badge').inputs.get('appearance');
  assert.deepEqual([...appearance.deprecatedValues.keys()], ['solid']);
  assert.match(appearance.deprecatedValues.get('solid'), /renamed to `soft`/);
});

test('marks deprecated inputs', () => {
  const modal = fake().components.get('generic-modal');
  assert.equal(modal.inputs.get('tone').deprecated, 'No longer has any effect.');
  assert.equal(modal.inputs.get('size').deprecated, null);
  assert.deepEqual(modal.inputs.get('size').values, ['sm', 'md', 'lg', 'xl']);
});

test('a new @deprecated value in the kit needs no code change', () => {
  const extraDts =
    "/** @deprecated Use `md`. */\ntype OldSize = 'medium';\n" +
    'declare class GenericChip {\n    readonly size: _angular_core.InputSignal<"sm" | OldSize>;\n' +
    '    static ɵcmp: _angular_core.ɵɵComponentDeclaration<GenericChip, "generic-chip", never, { "size": { "alias": "size"; "required": false; "isSignal": true; }; }, {}, never, never, true, never>;\n}\n';
  const size = fake({ extraDts }).components.get('generic-chip').inputs.get('size');
  assert.deepEqual([...size.deprecatedValues.keys()], ['medium']);
});

for (const note of [
  'Prefer `soft`.',
  'Replaced by `soft`.',
  '`solid` is deprecated in favor of `soft`.',
  '`solid` was removed; use `soft` instead.',
]) {
  test(`the replacement the kit recommends is never flagged: "${note}"`, () => {
    const extraDts =
      `/** @deprecated ${note} */\ntype Look = 'soft' | 'solid';\n` +
      'declare class GenericTag {\n    readonly look: _angular_core.InputSignal<Look>;\n' +
      '    static ɵcmp: _angular_core.ɵɵComponentDeclaration<GenericTag, "generic-tag", never, { "look": { "alias": "look"; "required": false; "isSignal": true; }; }, {}, never, never, true, never>;\n}\n';
    const look = fake({ extraDts }).components.get('generic-tag').inputs.get('look');
    assert.deepEqual([...look.deprecatedValues.keys()], ['solid']);
  });
}

test('converts lengths and picks the closest token', () => {
  assert.equal(toPx('1rem'), 16);
  assert.equal(toPx('12px'), 12);
  assert.equal(toPx('0'), 0);
  assert.equal(toPx('auto'), null);
  assert.equal(closestToken(fake(), 'space', 13), '--space-3');
  assert.equal(closestToken(fake({ tokens: ':root{}' }), 'space', 13), null);
});

test('returns null without a kit', () => {
  assert.equal(loadKitProfile(join(tmpdir(), 'no-such-kit')), null);
});

test('compares the installed version with the declared range', () => {
  assert.equal(isOlderThanDeclared('0.7.1', '^0.8.0'), true);
  assert.equal(isOlderThanDeclared('0.8.2', '^0.8.0'), false);
  assert.equal(isOlderThanDeclared(null, '^0.8.0'), false);
});

// Never fails: it runs inside `verify`, and a kit release must not block anyone's push. A format
// change only warns here; at run time the audit lists the rules it had to turn off.
test('smoke: the installed kit still has the format the profile expects (warning only)', t => {
  const uiDir = join(process.cwd(), 'node_modules', '@2026-p4-fe', 'ui');
  if (!existsSync(uiDir)) return t.skip('kit not installed');
  const profile = loadKitProfile(uiDir);
  const problems = [
    !profile?.version && 'no version',
    !(profile?.tokens.size > 0) && 'no tokens read from the kit CSS',
    !(profile?.components.size > 0) && 'no components read from the kit .d.ts',
  ].filter(Boolean);
  if (problems.length > 0) {
    t.diagnostic(`ui-review: the installed kit changed format: ${problems.join(', ')}`);
    t.skip('kit format changed; see the diagnostic');
  }
});
