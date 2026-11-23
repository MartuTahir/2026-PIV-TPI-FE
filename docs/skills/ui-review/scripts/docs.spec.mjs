import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { HUMAN, RULES } from './rules.mjs';

const rulesMd = readFileSync(join(import.meta.dirname, '..', 'rules.md'), 'utf8');

test('every rule and human check is documented in rules.md', () => {
  for (const { id } of [...RULES, ...HUMAN]) assert.match(rulesMd, new RegExp(`\\| ${id} \\|`), id);
});

test('rule ids are unique', () => {
  const ids = RULES.map(r => r.id);
  assert.equal(new Set(ids).size, ids.length);
});
