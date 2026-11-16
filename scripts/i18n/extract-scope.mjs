#!/usr/bin/env node
/**
 * Moves top-level groups of keys from the core dictionary to the dictionary of a scope, in every
 * language. Keys the startup code may read stay in the core.
 *
 * Usage: node scripts/i18n/extract-scope.mjs <scope> <group> [<group>...]
 * Then: npm run i18n:scopes:fix (declares the scope in the routes that read it).
 */
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  CORE,
  LOCALES,
  closure,
  createImportGraph,
  createKeyFinder,
  dictionaryPath,
  flatten,
  keysUsedBy,
  readDictionary,
  unflatten,
  writeDictionary,
} from '../harness/i18n-scopes-lib.mjs';

const ROOT = process.cwd();
const [scope, ...groups] = process.argv.slice(2);
if (!scope || groups.length === 0 || !/^[a-z][a-z0-9-]*$/.test(scope)) {
  console.error('Usage: node scripts/i18n/extract-scope.mjs <scope> <group> [<group>...]');
  process.exit(1);
}

const spanish = flatten(readDictionary(ROOT, CORE, 'es'));
const startup = keysUsedBy(
  closure(createImportGraph(), join(ROOT, 'src/main.ts'), { followDynamic: false }),
  createKeyFinder(spanish.keys()),
);
const moves = key => groups.includes(key.split('.')[0]) && !startup.has(key);

let moved = 0;
for (const locale of LOCALES) {
  const core = flatten(readDictionary(ROOT, CORE, locale));
  const path = dictionaryPath(ROOT, scope, locale);
  const target = existsSync(path) ? flatten(readDictionary(ROOT, scope, locale)) : new Map();
  for (const [key, text] of [...core]) {
    if (!moves(key)) continue;
    target.set(key, text);
    core.delete(key);
    if (locale === 'es') moved++;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeDictionary(ROOT, scope, locale, unflatten(target));
  writeDictionary(ROOT, CORE, locale, unflatten(core));
}
console.log(`[i18n:extract] moved ${moved} key(s) of [${groups.join(', ')}] to the ${scope} scope`);
