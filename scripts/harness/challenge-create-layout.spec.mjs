import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// The create screen has to fit one 1920x1080 screen without scroll. Jsdom has no layout, so these
// tests pin the CSS contract that makes it fit; the measured fit is a browser check (see the PR).
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const PAGE = 'src/app/features/challenges/pages/challenge-create-page/';
const layout = read(`${PAGE}challenge-create-page.layout.css`);
const card = read(
  'src/app/features/challenges/ui/challenge-definition-card/challenge-definition-card.component.css',
);
const wide = card.slice(card.indexOf('@container definition-card'));

test('the editor no longer reserves the height of the old single-column stack', () => {
  assert.doesNotMatch(layout, /683px/);
  const rule = layout.slice(layout.indexOf('.create-page .rt-doc {'));
  assert.match(rule, /height: var\(--rt-doc-height, 200px\)/);
  assert.match(rule, /min-height: var\(--rt-doc-min, 0\)/);
  assert.match(rule, /flex-grow: var\(--rt-doc-grow, 0\)/);
});

test('a narrow card keeps type and difficulty side by side, modality below', () => {
  const side = card.slice(card.indexOf('.def-side {'), card.indexOf('.card {'));
  assert.match(side, /grid-column: 1 \/ -1/);
  assert.match(side, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});

test('a wide card puts the side column beside the editor and keeps the technologies below', () => {
  assert.match(card, /\.card \{\n {2}container: definition-card \/ inline-size;/);
  assert.match(wide, /\(min-width: 48rem\)/);
  assert.match(wide, /grid-template-columns: minmax\(0, 1\.7fr\) minmax\(0, 1fr\)/);
  assert.match(wide, /\.def-side \{\n {4}grid-column: 2;\n {4}grid-row: 1;/);
  assert.match(wide, /\.practical-only\.full \{\n {4}grid-row: 2;/);
});

test('the wide editor grows into the side column and has a floor between 120px and 300px', () => {
  assert.match(wide, /--rt-doc-height: auto/);
  assert.match(wide, /--rt-doc-grow: 1/);
  const [, floor, reserve, ceiling] =
    wide.match(/--rt-doc-min: clamp\((\d+)px, calc\(100dvh - (\d+)px\), (\d+)px\)/) ?? [];
  assert.equal(floor, '120');
  assert.equal(ceiling, '300');
  // 258px of chrome plus the 653px card measured at 1080px of height, plus the margin.
  assert.ok(Number(reserve) >= 911, `reserve ${reserve}px leaves no margin`);
});

test('nothing is clipped or hidden to make the card fit', () => {
  for (const css of [wide, card.slice(card.indexOf('.def-side {'))]) {
    assert.doesNotMatch(css, /overflow:\s*hidden|display:\s*none|visibility:\s*hidden|zoom:/);
  }
});
