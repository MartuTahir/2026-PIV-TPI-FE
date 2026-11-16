#!/usr/bin/env node
/**
 * i18n scopes gate. The dictionaries are split so the first render downloads only what it shows:
 * a core dictionary, and one per scope that a lazy route loads through `withI18n`. This check keeps
 * that split sound:
 *
 * 1. every dictionary exists in es, en and pt with the same keys, and no key lives in two of them;
 * 2. a top-level group is spread over the core and at most one scope;
 * 3. every key the startup code may read is in the core dictionary;
 * 4. every `withI18n([...], () => import(...))` declares exactly the scopes its route reads;
 * 5. no lazy import of the startup code reads a scope without declaring it;
 * 6. the generated loaders (`i18n-scopes.generated.ts`, `dictionaries.testing.ts`) are up to date.
 *
 * Keys built entirely at runtime are not seen; the app loads their scope on first use instead.
 *
 * Usage: node scripts/harness/check-i18n-scopes.mjs [--fix]
 *   --fix moves startup keys to the core, rewrites the scopes of `withI18n` and the generated files.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CORE,
  LOCALES,
  WITH_I18N,
  closure,
  createImportGraph,
  createKeyFinder,
  display,
  flatten,
  keyOwners,
  keysUsedBy,
  readDictionary,
  scopeNames,
  scopeNamespaces,
  unflatten,
  writeDictionary,
} from './i18n-scopes-lib.mjs';
import { generatedFiles } from './i18n-scopes-generate.mjs';

const ROOT = process.cwd();
const FIX = process.argv.includes('--fix');
const ENTRY = join(ROOT, 'src/main.ts');
const problems = [];
const fixed = [];

// 1. Same dictionaries and keys in every language; no key in two dictionaries.
const scopes = scopeNames(ROOT);
for (const scope of [CORE, ...scopes]) {
  const [spanish, ...others] = LOCALES.map(locale => {
    try {
      return new Set(flatten(readDictionary(ROOT, scope, locale)).keys());
    } catch {
      problems.push(`${scope}: the ${locale} dictionary is missing or is not valid JSON`);
      return new Set();
    }
  });
  others.forEach((keys, index) => {
    const locale = LOCALES[index + 1];
    const lacking = [...spanish].filter(key => !keys.has(key));
    const extra = [...keys].filter(key => !spanish.has(key));
    if (lacking.length)
      problems.push(
        `${scope}/${locale}: ${lacking.length} key(s) of es missing, e.g. ${lacking[0]}`,
      );
    if (extra.length)
      problems.push(`${scope}/${locale}: ${extra.length} key(s) that es lacks, e.g. ${extra[0]}`);
  });
}
const { owners, duplicated } = keyOwners(ROOT, 'es');
for (const key of duplicated) problems.push(`key in two dictionaries: ${key}`);

// 2. A top-level group belongs to one scope at most (the app finds the scope of a key by it).
const namespaces = scopeNamespaces(ROOT);
const namespaceScope = new Map();
for (const [scope, groups] of Object.entries(namespaces)) {
  for (const group of groups) {
    if (namespaceScope.has(group))
      problems.push(`group "${group}" is in two scopes: ${namespaceScope.get(group)} and ${scope}`);
    else namespaceScope.set(group, scope);
  }
}

const graph = createImportGraph();
const findKeys = createKeyFinder(owners.keys());
const scopesOf = keys =>
  [
    ...new Set([...keys].map(key => owners.get(key)).filter(scope => scope && scope !== CORE)),
  ].sort();

// 3. What may run before the first render reads the core only.
const startupFiles = closure(graph, ENTRY, { followDynamic: false });
const startupKeys = keysUsedBy(startupFiles, findKeys);
const outsideCore = [...startupKeys].filter(key => owners.get(key) !== CORE);
if (outsideCore.length) {
  if (FIX) {
    moveToCore(outsideCore);
    fixed.push(`moved ${outsideCore.length} startup key(s) to the core dictionary`);
  } else {
    problems.push(
      `${outsideCore.length} key(s) read by the startup code are not in the core dictionary, e.g. ` +
        `${outsideCore[0]} (${owners.get(outsideCore[0])})`,
    );
  }
}

// 4. Each lazy route declares the scopes it reads.
const declaringFiles = new Set();
for (const file of closure(graph, ENTRY, { followDynamic: true })) {
  if (graph.imports(file).declared.length) declaringFiles.add(file);
}
// A route file that only another declared route loads is still reached above: boundaries stop the
// walk of a parent, not the discovery of who declares.
for (const file of [...declaringFiles]) collectDeclaring(file);
function collectDeclaring(file) {
  for (const site of graph.imports(file).declared) {
    for (const reached of closure(graph, site.target, { followDynamic: true })) {
      if (graph.imports(reached).declared.length && !declaringFiles.has(reached)) {
        declaringFiles.add(reached);
        collectDeclaring(reached);
      }
    }
  }
}
for (const file of declaringFiles) {
  let source = readFileSync(file, 'utf8');
  let changed = false;
  source = source.replace(WITH_I18N, (match, declared, specifier) => {
    const site = graph.imports(file).declared.find(entry => entry.specifier === specifier);
    if (!site) return match;
    const needed = scopesOf(
      keysUsedBy(closure(graph, site.target, { followDynamic: true }), findKeys),
    );
    const current = [...declared.matchAll(/['"]([^'"]+)['"]/g)].map(scope => scope[1]);
    if (current.join() === needed.join()) return match;
    if (!FIX) {
      problems.push(
        `${display(ROOT, file)}: withI18n of '${specifier}' declares [${current.join(', ')}] but ` +
          `reads [${needed.join(', ')}]`,
      );
      return match;
    }
    changed = true;
    return match.replace(`[${declared}]`, `[${needed.map(scope => `'${scope}'`).join(', ')}]`);
  });
  if (changed) {
    writeFileSync(file, source);
    fixed.push(`updated the scopes declared in ${display(ROOT, file)}`);
  }
}

// 5. A lazy import of the startup code that reads a scope must declare it.
for (const file of startupFiles) {
  for (const target of graph.imports(file).dynamic) {
    const needed = scopesOf(keysUsedBy(closure(graph, target, { followDynamic: true }), findKeys));
    if (needed.length)
      problems.push(
        `${display(ROOT, file)}: the lazy import of ${display(ROOT, target)} reads ` +
          `[${needed.join(', ')}]; load it through withI18n([${needed.map(s => `'${s}'`).join(', ')}], …)`,
      );
  }
}

// 6. Generated files.
for (const [path, content] of Object.entries(generatedFiles(ROOT))) {
  const full = join(ROOT, path);
  if (existsSync(full) && readFileSync(full, 'utf8') === content) continue;
  if (FIX) {
    writeFileSync(full, content);
    fixed.push(`wrote ${path}`);
  } else {
    problems.push(`${path} is out of date`);
  }
}

for (const line of fixed) console.log(`[check:i18n-scopes] ${line}`);
if (problems.length) {
  console.error(`[check:i18n-scopes] ${problems.length} problem(s):`);
  for (const line of problems) console.error(`  ${line}`);
  console.error('Run: npm run i18n:scopes:fix (see docs/i18n-scopes.md)');
  process.exit(1);
}
console.log(
  `[check:i18n-scopes] OK (${scopes.length} scope(s), ${startupKeys.size} startup key(s) in the core)`,
);

/** Moves keys from their scope dictionary to the core one, in every language. */
function moveToCore(keys) {
  const byScope = new Map();
  for (const key of keys) {
    const scope = owners.get(key);
    if (!scope) continue;
    byScope.set(scope, [...(byScope.get(scope) ?? []), key]);
  }
  for (const locale of LOCALES) {
    const core = flatten(readDictionary(ROOT, CORE, locale));
    for (const [scope, moved] of byScope) {
      const entries = flatten(readDictionary(ROOT, scope, locale));
      for (const key of moved) {
        if (!entries.has(key)) continue;
        core.set(key, entries.get(key));
        entries.delete(key);
      }
      writeDictionary(ROOT, scope, locale, unflatten(entries));
    }
    writeDictionary(ROOT, CORE, locale, unflatten(core));
  }
  for (const key of keys) owners.set(key, CORE);
}
