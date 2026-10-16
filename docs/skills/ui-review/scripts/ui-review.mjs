#!/usr/bin/env node
/**
 * ui-review: non-blocking audit of how a feature (or a pull request) uses @2026-p4-fe/ui and the
 * project design rules. Rules: docs/skills/ui-review/rules.md.
 *
 *   node docs/skills/ui-review/scripts/ui-review.mjs courses            # module (src/app/features/courses)
 *   node docs/skills/ui-review/scripts/ui-review.mjs src/app/core/layout # any folder under src/app
 *   node docs/skills/ui-review/scripts/ui-review.mjs --pr [--base origin/develop]
 *   flags: --json (raw findings), --out <file> (write instead of print), --strict (exit 1 on findings)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { harnessDebt, harnessRegressions } from './harness.mjs';
import { isOlderThanDeclared, loadKitProfile } from './kit-profile.mjs';
import { renderModuleReport, renderPrComment } from './report.mjs';
import { RULES } from './rules.mjs';
import { changedLines, collectFiles, isAudited, loadContexts, runRules, toPosix } from './scan.mjs';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const flag = name => args.includes(name);
const option = name => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const positional = args.filter(
  (arg, i) => !arg.startsWith('--') && !['--base', '--out'].includes(args[i - 1]),
);

function emit(text) {
  const out = option('--out');
  if (!out) return console.log(text);
  const file = resolve(ROOT, out);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  console.log(`[ui-review] Informe escrito en ${out}`);
}

/** The audit could not run: explain why; under --strict that is a failure, not a pass. */
function stop(message) {
  console.error(`[ui-review] ${message}`);
  process.exit(flag('--strict') ? 1 : 0);
}

const profile = loadKitProfile(join(ROOT, 'node_modules', '@2026-p4-fe', 'ui'));
if (!profile) {
  stop(
    'No encuentro @2026-p4-fe/ui en node_modules. Corré `npm install` (o `npm run auth` si falla) desde la raíz del repo.',
  );
}
const pkgFile = join(ROOT, 'package.json');
const declared = existsSync(pkgFile)
  ? JSON.parse(readFileSync(pkgFile, 'utf8')).dependencies?.['@2026-p4-fe/ui']
  : null;
const outdated = isOlderThanDeclared(profile.version, declared);
const date = new Date().toISOString().slice(0, 10);

let findingsCount = 0;
if (flag('--pr')) {
  let changed;
  try {
    changed = changedLines(ROOT, option('--base') ?? 'origin/develop');
  } catch (error) {
    stop(error.message);
  }
  const files = [...changed.keys()].filter(file => isAudited(file) && existsSync(join(ROOT, file)));
  const all = runRules(RULES, loadContexts(ROOT, files, profile), profile);
  const findings = all.findings.filter(f => changed.get(f.file)?.has(f.line));
  const regressions = harnessRegressions(ROOT, files);
  const result = { findings, inactive: all.inactive };
  findingsCount = findings.length + regressions.length;
  emit(
    flag('--json')
      ? JSON.stringify({ version: profile.version, ...result, regressions }, null, 2)
      : renderPrComment({
          version: profile.version,
          outdated,
          result,
          regressions,
          olderCount: all.findings.length - findings.length,
        }),
  );
} else {
  const target = positional[0];
  if (!target) {
    stop('Indicá un feature (p. ej. `courses`) o una carpeta de src/app, o usá --pr.');
  }
  const posix = toPosix(target).replace(/\/$/, '');
  const dir = posix.includes('/') ? posix : `src/app/features/${posix}`;
  const files = collectFiles(ROOT, dir);
  if (files.length === 0) {
    stop(`No hay archivos para auditar en ${dir}.`);
  }
  const result = runRules(RULES, loadContexts(ROOT, files, profile), profile);
  const debt = harnessDebt(ROOT, files);
  const regressions = harnessRegressions(ROOT, files);
  findingsCount = result.findings.length + regressions.length;
  emit(
    flag('--json')
      ? JSON.stringify({ version: profile.version, ...result, debt, regressions }, null, 2)
      : renderModuleReport({
          target,
          version: profile.version,
          outdated,
          result,
          debt,
          regressions,
          date,
        }),
  );
}
// exitCode instead of exit(): a long report piped to another process must not be cut off.
process.exitCode = flag('--strict') && findingsCount > 0 ? 1 : 0;
