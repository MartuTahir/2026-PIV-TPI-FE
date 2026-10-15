/** Which files the audit reads, how it sees them (contexts, tags, attributes) and what a PR changed. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Game scenes keep their own look on purpose (project decision); the harness covers them. */
export const EXCLUDED = [
  'ui/arcade-walkway/',
  'ui/rosco-',
  'ui/avatar-sprite/',
  'roadmap/engine/',
  'roadmap/domain/',
  'pages/worlds-page/',
];

export const toPosix = path => path.replaceAll('\\', '/');

export const isAudited = rel =>
  /\.(html|css|ts)$/.test(rel) &&
  !rel.endsWith('.spec.ts') &&
  rel.startsWith('src/app/') &&
  !EXCLUDED.some(part => rel.includes(part));

export function collectFiles(root, dir) {
  const out = [];
  const walk = current => {
    if (!existsSync(current)) return;
    for (const entry of readdirSync(current)) {
      const full = join(current, entry);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(toPosix(relative(root, full)));
    }
  };
  walk(join(root, dir));
  return out.filter(isAudited).sort();
}

function templatesOf(rel, text) {
  if (rel.endsWith('.html')) return [{ text, offset: 0 }];
  if (!rel.endsWith('.ts')) return [];
  return [...text.matchAll(/\btemplate\s*:\s*`([\s\S]*?)`/g)].map(match => ({
    text: match[1],
    offset: match.index + match[0].indexOf('`') + 1,
  }));
}

export function makeContext(rel, text, profile, siblings = {}) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
  const lineOf = index => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= index) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  return {
    path: rel,
    text,
    lines: text.split('\n'),
    lineOf,
    templates: templatesOf(rel, text),
    profile,
    siblings,
  };
}

export function loadContexts(root, files, profile) {
  return files.map(rel => {
    const text = readFileSync(join(root, rel), 'utf8');
    const siblings = {};
    if (rel.includes('/pages/') && rel.endsWith('.component.ts')) {
      for (const ext of ['html', 'css']) {
        const sibling = join(root, rel.replace(/\.ts$/, `.${ext}`));
        if (existsSync(sibling)) siblings[ext] = readFileSync(sibling, 'utf8');
      }
    }
    return makeContext(rel, text, profile, siblings);
  });
}

const ATTR = /([[(]{0,2}[\w.:@\-*#]+[\])]{0,2})(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;

function attrsOf(source, base) {
  return [...source.matchAll(ATTR)].map(match => {
    const raw = match[1];
    return {
      raw,
      name: raw.replace(/^[[(]+|[\])]+$/g, '').replace(/^attr\./, ''),
      bound: raw.startsWith('['),
      event: raw.startsWith('('),
      value: match[2] ?? match[3] ?? null,
      index: base + match.index,
    };
  });
}

/** The literal a static attribute or a `[x]="'literal'"` binding carries; null otherwise. */
export function staticValue(attr) {
  if (attr.event || attr.value === null) return null;
  if (!attr.bound) return attr.value;
  return /^'([^']*)'$/.exec(attr.value.trim())?.[1] ?? null;
}

const TAG = /<([a-z][\w-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g;

export function* tagsIn(ctx, nameTest) {
  for (const template of ctx.templates) {
    for (const match of template.text.matchAll(TAG)) {
      if (!nameTest.test(match[1])) continue;
      const end = match.index + match[0].length;
      const close = template.text.indexOf(`</${match[1]}>`, end);
      yield {
        name: match[1],
        attrs: attrsOf(match[2], template.offset + match.index + 1 + match[1].length),
        index: template.offset + match.index,
        end: template.offset + end,
        inner: match[0].endsWith('/>') || close < 0 ? '' : template.text.slice(end, close),
      };
    }
  }
}

const EXEMPT = /ui-kit#\d+|ui-review:/;
export const isExempt = (lines, line) =>
  EXEMPT.test(lines[line - 1] ?? '') || EXEMPT.test(lines[line - 2] ?? '');

export function runRules(rules, contexts, profile) {
  const inactive = [];
  const active = rules.filter(rule => {
    const reason = rule.requires?.(profile) ?? null;
    if (reason) inactive.push({ id: rule.id, title: rule.title, reason });
    return !reason;
  });
  const findings = [];
  for (const ctx of contexts) {
    for (const rule of active) {
      if (!rule.applies(ctx.path)) continue;
      for (const finding of rule.check(ctx)) {
        if (isExempt(ctx.lines, finding.line)) continue;
        findings.push({
          id: rule.id,
          title: rule.title,
          severity: rule.severity,
          file: ctx.path,
          ...finding,
        });
      }
    }
  }
  return { findings, inactive };
}

/** Variables that bind git to one repository; git hooks export them (e.g. GIT_DIR in pre-push). */
const GIT_REPO_ENV = [
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_COMMON_DIR',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_PREFIX',
];

/** The environment without them, so git always works on the repository of its `cwd`. */
export const gitEnv = () =>
  Object.fromEntries(Object.entries(process.env).filter(([key]) => !GIT_REPO_ENV.includes(key)));

/** Lines added or modified since the merge base with `base`, plus every line of untracked files. */
export function changedLines(root, base) {
  // quotepath off: non-ASCII paths come out as-is; stderr ignored: no git warnings in the report.
  const git = (...args) =>
    execFileSync('git', ['-c', 'core.quotepath=off', ...args], {
      cwd: root,
      env: gitEnv(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  let mergeBase;
  try {
    mergeBase = git('merge-base', base, 'HEAD').trim();
  } catch {
    throw new Error(
      `No encuentro la rama base "${base}". Corré \`git fetch origin\` o pasá --base <rama>.`,
    );
  }
  const out = new Map();
  let file = null;
  const diff = git(
    'diff',
    '--no-color',
    '--no-ext-diff',
    '--src-prefix=a/',
    '--dst-prefix=b/',
    '-U0',
    '-M',
    '--diff-filter=ACMR',
    mergeBase,
  );
  for (const line of diff.split('\n')) {
    const header = /^\+\+\+ b\/(.+?)\r?$/.exec(line);
    if (header) {
      file = toPosix(header[1]);
      out.set(file, new Set());
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk && file) {
      const start = Number(hunk[1]);
      const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
      for (let i = 0; i < count; i++) out.get(file).add(start + i);
    }
  }
  const untracked = git('ls-files', '--others', '--exclude-standard', '-z').split('\0');
  for (const rel of untracked.filter(isAudited)) {
    const lines = readFileSync(join(root, rel), 'utf8').split('\n');
    const count = lines.at(-1) === '' ? lines.length - 1 : lines.length;
    out.set(toPosix(rel), new Set(Array.from({ length: count }, (_, i) => i + 1)));
  }
  return out;
}
