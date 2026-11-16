/**
 * Shared by the i18n scope tools: reads the dictionaries (the core one and one per scope), follows
 * the imports of the app and finds which translation keys a set of files reads.
 *
 * Layout: `src/assets/i18n/<lang>.json` is the core dictionary, loaded before the first render;
 * `src/assets/i18n/<scope>/<lang>.json` is the dictionary of a scope, loaded with the routes that
 * declare it (`withI18n`).
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

export const LOCALES = ['es', 'en', 'pt'];
export const I18N_DIR = 'src/assets/i18n';
/** Name the core dictionary goes by in reports; it is not a folder. */
export const CORE = 'core';

/** Flat `a.b.c` -> text entries of a nested dictionary, in file order. */
export function flatten(node, prefix = '', out = new Map()) {
  for (const [key, value] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object') flatten(value, path, out);
    else out.set(path, value);
  }
  return out;
}

/** Nested dictionary of flat entries, keeping their order. */
export function unflatten(entries) {
  const root = {};
  for (const [path, value] of entries) {
    const parts = path.split('.');
    let node = root;
    for (const part of parts.slice(0, -1)) node = node[part] ??= {};
    node[parts.at(-1)] = value;
  }
  return root;
}

/** Names of the scopes that have a dictionary folder. */
export function scopeNames(root) {
  const dir = join(root, I18N_DIR);
  return readdirSync(dir)
    .filter(entry => statSync(join(dir, entry)).isDirectory())
    .sort();
}

export function dictionaryPath(root, scope, locale) {
  return scope === CORE
    ? join(root, I18N_DIR, `${locale}.json`)
    : join(root, I18N_DIR, scope, `${locale}.json`);
}

export function readDictionary(root, scope, locale) {
  return JSON.parse(readFileSync(dictionaryPath(root, scope, locale), 'utf8'));
}

export function writeDictionary(root, scope, locale, dictionary) {
  writeFileSync(dictionaryPath(root, scope, locale), `${JSON.stringify(dictionary, null, 2)}\n`);
}

/** Every key of a language with the dictionary that holds it: flat key -> scope name. */
export function keyOwners(root, locale) {
  const owners = new Map();
  const duplicated = [];
  for (const scope of [CORE, ...scopeNames(root)]) {
    for (const key of flatten(readDictionary(root, scope, locale)).keys()) {
      if (owners.has(key)) duplicated.push(`${key} (${owners.get(key)} and ${scope})`);
      else owners.set(key, scope);
    }
  }
  return { owners, duplicated };
}

/** Top-level groups of each scope dictionary: scope name -> sorted group names. */
export function scopeNamespaces(root, locale = 'es') {
  return Object.fromEntries(
    scopeNames(root).map(scope => [scope, Object.keys(readDictionary(root, scope, locale)).sort()]),
  );
}

const STATIC_IMPORT =
  /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/g;
const DYNAMIC_IMPORT = /import\(\s*['"]([^'"]+)['"]\s*\)/g;
const TEMPLATE_URL = /templateUrl:\s*['"]([^'"]+)['"]/g;
/** `withI18n(['a', 'b'], () => import('./x.routes')…`: a lazy route and the scopes it declares. */
export const WITH_I18N =
  /withI18n\(\s*\[([^\]]*)\]\s*,\s*\(\)\s*=>\s*import\(\s*['"]([^'"]+)['"]\s*\)/g;

function resolveModule(from, specifier) {
  if (!specifier.startsWith('.')) return null;
  const base = resolve(dirname(from), specifier);
  for (const candidate of [base, `${base}.ts`, join(base, 'index.ts')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/**
 * Reads the imports of the app sources once.
 * @returns `imports(file)`: what a file imports, split by how; `declared(file)`: the lazy routes a
 * file wraps in `withI18n`, with the scopes each one declares.
 */
export function createImportGraph() {
  const cache = new Map();
  const read = file => {
    let entry = cache.get(file);
    if (entry) return entry;
    const source = file.endsWith('.ts') ? readFileSync(file, 'utf8') : '';
    const targets = pattern =>
      [...source.matchAll(pattern)].map(match => resolveModule(file, match[1])).filter(Boolean);
    const declared = [...source.matchAll(WITH_I18N)]
      .map(match => ({
        scopes: [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map(scope => scope[1]),
        specifier: match[2],
        target: resolveModule(file, match[2]),
      }))
      .filter(site => site.target);
    const boundaries = new Set(declared.map(site => site.target));
    entry = {
      static: [...targets(STATIC_IMPORT), ...targets(TEMPLATE_URL)].filter(
        target => !target.endsWith('.spec.ts'),
      ),
      // A lazy route wrapped in `withI18n` loads its own scopes: it is not part of its parent.
      dynamic: targets(DYNAMIC_IMPORT).filter(target => !boundaries.has(target)),
      declared,
    };
    cache.set(file, entry);
    return entry;
  };
  return { imports: read };
}

/**
 * Files reachable from `entry`.
 * @param followDynamic also through `import()` (what a route may show), or only through static
 * imports (what runs before the first render)
 */
export function closure(graph, entry, { followDynamic }) {
  const seen = new Set();
  const pending = [entry];
  while (pending.length) {
    const file = pending.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const { static: fixed, dynamic } = graph.imports(file);
    pending.push(...fixed, ...(followDynamic ? dynamic : []));
  }
  return seen;
}

const KEY_LITERAL = /['"`]([A-Za-z][A-Za-z0-9_-]*\.[^'"`\s<>|,;=]*)/g;

/**
 * Finds the translation keys a source reads. A literal key counts as itself; a literal that names
 * a group (`'courses.roles'`) or builds a key at runtime (`` `courses.roles.${role}` ``) counts as
 * every key under that group, since any of them may be asked for.
 * @param allKeys every flat key of the dictionaries
 * @returns a function from a source text to the keys it may read
 */
export function createKeyFinder(allKeys) {
  const keys = new Set(allKeys);
  const namespaces = new Set([...keys].map(key => key.split('.')[0]));
  const sorted = [...keys].sort();
  const under = new Map();
  const keysUnder = prefix => {
    let found = under.get(prefix);
    if (!found) {
      found = sorted.filter(key => key.startsWith(`${prefix}.`));
      under.set(prefix, found);
    }
    return found;
  };
  return source => {
    const used = new Set();
    for (const [, literal] of source.matchAll(KEY_LITERAL)) {
      if (!namespaces.has(literal.split('.')[0])) continue;
      if (keys.has(literal)) {
        used.add(literal);
        continue;
      }
      const prefix = literal.split('${')[0].replace(/\.+$/, '');
      if (prefix) for (const key of keysUnder(prefix)) used.add(key);
    }
    return used;
  };
}

/** Keys read by a set of files (`.ts` and the templates they name). */
export function keysUsedBy(files, findKeys) {
  const used = new Set();
  for (const file of files) {
    for (const key of findKeys(readFileSync(file, 'utf8'))) used.add(key);
  }
  return used;
}

/** Every `.ts` file under a folder, specs left out. */
export function sourceFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (full.endsWith('.ts') && !full.endsWith('.spec.ts')) out.push(full);
  }
  return out;
}

export const display = (root, file) => relative(root, file);
