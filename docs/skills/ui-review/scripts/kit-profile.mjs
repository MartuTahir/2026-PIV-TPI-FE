/**
 * Reads what the installed @2026-p4-fe/ui offers, so ui-review never hardcodes kit names:
 * tokens (CSS), components and directives with their inputs (types .d.ts), the values each input
 * accepts (string-literal unions) and what the kit marks @deprecated.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { readKitTokenDeclarations } from '../../../../scripts/harness/kit-tokens.mjs';

const DTS = join('types', '2026-p4-fe-ui.d.ts');
const JSDOC = String.raw`(?:\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\s*)?`;

/** px value of a length (`1rem` = 16), 0 for `0`, null for anything else. */
export function toPx(value) {
  const match = /^(-?\d*\.?\d+)(px|rem|em)?$/.exec(String(value).trim());
  if (!match) return null;
  const n = Number(match[1]);
  if (!match[2]) return n === 0 ? 0 : null;
  return match[2] === 'px' ? n : n * 16;
}

/** `--space-4` -> `space`, `--radius-card` -> `radius`. */
export const family = name => /^--([a-z0-9]+)/.exec(name)?.[1] ?? null;

export const tokensOf = (profile, fam) => [...profile.tokens.keys()].filter(n => family(n) === fam);

export function closestToken(profile, fam, px) {
  let best = null;
  for (const name of tokensOf(profile, fam)) {
    const value = toPx(profile.tokens.get(name));
    if (value === null) continue;
    if (!best || Math.abs(value - px) < Math.abs(best.value - px)) best = { name, value };
  }
  return best?.name ?? null;
}

export const hasComponent = (profile, selector) => profile.components.has(selector);
export const hasDirective = (profile, attr) =>
  [...profile.directives.keys()].some(selector => selector.includes(`[${attr}]`));

/** True when `installed` is below the minimum of a `^x.y.z` / `~x.y.z` / `x.y.z` range. */
export function isOlderThanDeclared(installed, range) {
  const cur = /(\d+)\.(\d+)\.(\d+)/.exec(installed ?? '');
  const min = /(\d+)\.(\d+)\.(\d+)/.exec(range ?? '');
  if (!cur || !min) return false;
  for (let i = 1; i <= 3; i++) {
    if (Number(cur[i]) !== Number(min[i])) return Number(cur[i]) < Number(min[i]);
  }
  return false;
}

function deprecatedNote(doc) {
  if (!doc || !doc.includes('@deprecated')) return null;
  const note = doc
    .split('@deprecated')[1]
    .replace(/^\s*\*\s?/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return note || 'deprecated';
}

/** Splits `a | b` or `A, B` at the top level only (ignores separators inside <>, (), {}). */
function splitTop(expr, separator) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const char of expr) {
    if ('<({'.includes(char)) depth++;
    if ('>)}'.includes(char)) depth--;
    if (char === separator && depth === 0) {
      parts.push(current);
      current = '';
    } else current += char;
  }
  parts.push(current);
  return parts.map(part => part.trim()).filter(Boolean);
}

/**
 * Values a deprecation note really deprecates: the backticked union values it names, except the
 * ones it presents as the replacement ("renamed to `soft`", "use `md`"). No named value = all.
 */
function deprecatedSubset(note, values) {
  const mentions = [...note.matchAll(/`([^`]+)`/g)].map(match => ({
    value: match[1],
    replacement: /(?:\bto|\buse|\bas|\bby|\bof|\bprefer|\binstead|\breplacement:?|→)\s*$/i.test(
      note.slice(0, match.index),
    ),
  }));
  // A value presented once as the replacement is never deprecated, even if named again later.
  const replacements = new Set(mentions.filter(m => m.replacement).map(m => m.value));
  const named = [
    ...new Set(mentions.map(m => m.value).filter(v => values.includes(v) && !replacements.has(v))),
  ];
  return named.length > 0 ? named : values.filter(v => !replacements.has(v));
}

function parseAliases(dts) {
  const aliases = new Map();
  const re = new RegExp(`${JSDOC}(?:declare )?type (\\w+)(?:<[^=]*>)? = ([^;]+);`, 'g');
  for (const match of dts.matchAll(re)) {
    aliases.set(match[2], { expr: match[3], deprecated: deprecatedNote(match[1]) });
  }
  return aliases;
}

function resolveUnion(expr, aliases, seen = new Set()) {
  const values = [];
  const deprecatedValues = new Map();
  let open = false;
  for (const part of splitTop(expr, '|')) {
    const literal = /^(['"])(.*)\1$/.exec(part);
    if (literal) {
      values.push(literal[2]);
      continue;
    }
    const name = part.replace(/^[\w$]+\./, '');
    const alias = aliases.get(name);
    if (!alias || seen.has(name)) {
      open = true;
      continue;
    }
    const inner = resolveUnion(alias.expr, aliases, new Set([...seen, name]));
    if (inner.values === null) open = true;
    else values.push(...inner.values);
    inner.deprecatedValues.forEach((note, value) => deprecatedValues.set(value, note));
    if (alias.deprecated && inner.values) {
      for (const value of deprecatedSubset(alias.deprecated, inner.values)) {
        deprecatedValues.set(value, alias.deprecated);
      }
    }
  }
  return { values: open ? null : [...new Set(values)], deprecatedValues };
}

function parseClasses(dts, aliases) {
  const classes = [];
  for (const match of dts.matchAll(/declare class (\w+)[^{]*\{([\s\S]*?)\n\}/g)) {
    const [, className, body] = match;
    const decl = /ɵɵ(?:Component|Directive)Declaration<\w+, "([^"]*)", [^,]+, \{(.*?)\}, \{/.exec(
      body,
    );
    if (!decl) continue;
    const members = new Map();
    const memberRe = new RegExp(
      `${JSDOC}readonly (\\w+): _angular_core\\.(InputSignalWithTransform|InputSignal|ModelSignal)<(.+)>;`,
      'g',
    );
    for (const member of body.matchAll(memberRe)) {
      const args = splitTop(member[4], ',');
      const typeExpr = member[3] === 'InputSignalWithTransform' ? args[args.length - 1] : args[0];
      members.set(member[2], {
        deprecated: deprecatedNote(member[1]),
        ...resolveUnion(typeExpr, aliases),
      });
    }
    const inputs = new Map();
    for (const input of decl[2].matchAll(/"(\w+)": \{ "alias": "(\w+)"/g)) {
      const member = members.get(input[1]);
      inputs.set(input[2], {
        name: input[1],
        values: member?.values ?? null,
        deprecatedValues: member?.deprecatedValues ?? new Map(),
        deprecated: member?.deprecated ?? null,
      });
    }
    classes.push({ className, selector: decl[1], inputs });
  }
  return classes;
}

export function loadKitProfile(uiDir) {
  const pkgFile = join(uiDir, 'package.json');
  if (!existsSync(pkgFile)) return null;
  const version = JSON.parse(readFileSync(pkgFile, 'utf8')).version ?? null;
  const tokens = new Map();
  for (const { name, value } of readKitTokenDeclarations(uiDir)) {
    if (!tokens.has(name)) tokens.set(name, value);
  }
  const dtsFile = join(uiDir, DTS);
  const dts = existsSync(dtsFile) ? readFileSync(dtsFile, 'utf8') : '';
  const aliases = parseAliases(dts);
  const components = new Map();
  const directives = new Map();
  for (const cls of parseClasses(dts, aliases)) {
    for (const selector of cls.selector.split(',').map(s => s.trim())) {
      (/^generic-[\w-]+$/.test(selector) ? components : directives).set(selector, cls);
    }
  }
  return { version, tokens, components, directives };
}
