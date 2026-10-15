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

const warn = message => console.error(`[ui-review] ${message}`);

/**
 * New violations over the baseline (the harness prints at most 6 per file and category). Files go
 * in chunks: a whole folder does not fit the Windows command line (32k characters).
 */
export function harnessRegressions(
  root,
  files,
  { spawn = spawnSync, chunk = 150, onError = warn } = {},
) {
  const out = [];
  for (const [check, script, keep] of RUNS) {
    const list = files.filter(keep);
    if (list.length === 0 || !existsSync(join(root, script))) continue;
    for (let i = 0; i < list.length; i += chunk) {
      const run = spawn(process.execPath, [script, ...list.slice(i, i + chunk)], {
        cwd: root,
        encoding: 'utf8',
      });
      if (run.error) {
        onError(`No se pudo correr ${script}: ${run.error.message}. Corré npm run lint:all.`);
        continue;
      }
      const output = `${run.stdout ?? ''}\n${run.stderr ?? ''}`;
      const found = parseHarnessOutput(check, output);
      // Exit 1 with no violation lines is a crash, not a pass.
      if (run.status !== 0 && found.length === 0) {
        onError(`${script} falló: ${output.trim().split('\n').slice(-3).join(' ')}`);
        continue;
      }
      out.push(...found);
    }
  }
  return out;
}
