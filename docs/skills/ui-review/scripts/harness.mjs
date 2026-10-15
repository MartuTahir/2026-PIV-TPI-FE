/** Brings the blocking harness into the report: frozen debt (baselines) and new violations. */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BASELINES = [
  ['tokens', 'tokens-baseline.json'],
  ['ui-kit', 'ui-kit-baseline.json'],
];

export function harnessDebt(root, files) {
  const audited = new Set(files);
  const out = [];
  for (const [check, name] of BASELINES) {
    const full = join(root, '.harness', name);
    if (!existsSync(full)) continue;
    for (const [file, counts] of Object.entries(JSON.parse(readFileSync(full, 'utf8')))) {
      if (!audited.has(file)) continue;
      for (const [category, count] of Object.entries(counts)) {
        if (count > 0) out.push({ file, check, category, count });
      }
    }
  }
  return out;
}

export function parseHarnessOutput(check, output) {
  return [...output.matchAll(/^\s+(src\/\S+):(\d+) (.+)$/gm)].map(([, file, line, detail]) => ({
    file,
    line: Number(line),
    check,
    category: (check === 'tokens' ? /^\[([\w-]+)\]/ : /^<(\w+)>/).exec(detail)?.[1] ?? check,
    detail,
  }));
}

const RUNS = [
  ['tokens', 'scripts/harness/check-tokens.mjs', file => file.endsWith('.css')],
  ['ui-kit', 'scripts/harness/check-ui-kit-usage.mjs', file => /\.(html|ts)$/.test(file)],
];

/** New violations over the baseline (the harness prints at most 6 per file and category). */
export function harnessRegressions(root, files) {
  const out = [];
  for (const [check, script, keep] of RUNS) {
    const list = files.filter(keep);
    if (list.length === 0 || !existsSync(join(root, script))) continue;
    const run = spawnSync(process.execPath, [script, ...list], { cwd: root, encoding: 'utf8' });
    out.push(...parseHarnessOutput(check, `${run.stdout}\n${run.stderr}`));
  }
  return out;
}
