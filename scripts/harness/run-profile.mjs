#!/usr/bin/env node
/**
 * Test & Verification Runner for Hardware-Tailored Execution Profiles.
 * Target Hardware: Intel Core i5 11400f (6 cores / 12 threads), 16 GB RAM.
 *
 * Profiles:
 *  - pr: Changed PR files only + their matching specs + fast lint/harness checks.
 *  - balanced: Full verification + full test suite using 4 workers.
 *  - aggressive: Full verification + full test suite using 6-8 workers with parallelized static gates.
 */

import { spawn, execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const profile = process.argv[2] || 'balanced';

const PROFILES = {
  pr: {
    name: 'test-pr',
    vitestWorkers: 4,
    ngBuildWorkers: 4,
    description: 'Fast validations and tests strictly related to PR changes',
  },
  balanced: {
    name: 'test-equilibrado',
    vitestWorkers: 4,
    ngBuildWorkers: 4,
    description: 'Complete verify and unit tests with 4 balanced workers',
  },
  aggressive: {
    name: 'test-agresivo',
    vitestWorkers: 8,
    ngBuildWorkers: 6,
    description: 'Aggressive full verify with parallel static gates and 6-8 workers',
  },
};

if (!PROFILES[profile]) {
  console.error(`Invalid profile: "${profile}". Valid profiles: pr, balanced, aggressive.`);
  process.exit(1);
}

const config = PROFILES[profile];
const outputDir = path.resolve('evidence/test-profiles');
const reportFile = path.join(outputDir, `${config.name}-last-run.json`);

function runCommand(command, args, options = {}) {
  const started = Date.now();
  return new Promise(resolve => {
    const isNodeScript = command === 'node';
    const exe = isNodeScript ? process.execPath : command;
    const child = spawn(exe, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        ...(options.env || {}),
      },
      shell: options.shell ?? (process.platform === 'win32' && !isNodeScript),
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', d => {
      const str = d.toString();
      stdout += str;
      if (options.echo !== false) process.stdout.write(str);
    });

    child.stderr.on('data', d => {
      const str = d.toString();
      stderr += str;
      if (options.echo !== false) process.stderr.write(str);
    });

    child.on('close', code => {
      resolve({
        code: code ?? 1,
        durationMs: Date.now() - started,
        stdout,
        stderr,
      });
    });

    child.on('error', err => {
      resolve({
        code: 1,
        durationMs: Date.now() - started,
        stdout,
        stderr: stderr + '\n' + err.message,
      });
    });
  });
}

function getChangedFilesForPr() {
  const tryDiff = target => {
    try {
      return execFileSync('git', ['diff', '--name-only', target], { encoding: 'utf8' })
        .split(/\r?\n/)
        .map(s => s.trim().replaceAll('\\', '/'))
        .filter(Boolean);
    } catch {
      return null;
    }
  };

  let files = tryDiff('origin/develop...HEAD');
  if (!files || files.length === 0) {
    files = tryDiff('origin/develop');
  }
  if (!files || files.length === 0) {
    files = tryDiff('HEAD~1');
  }
  if (!files || files.length === 0) {
    files = [
      ...execFileSync('git', ['diff', '--name-only', '--diff-filter=ACMR', 'HEAD'], {
        encoding: 'utf8',
      }).split(/\r?\n/),
      ...execFileSync('git', ['ls-files', '--others', '--exclude-standard'], {
        encoding: 'utf8',
      }).split(/\r?\n/),
    ]
      .map(s => s.trim().replaceAll('\\', '/'))
      .filter(Boolean);
  }

  return [...new Set(files)].filter(f => existsSync(f));
}

function findSpecFilesFor(files) {
  const specs = new Set();
  for (const file of files) {
    if (file.endsWith('.spec.ts')) {
      specs.add(file);
      continue;
    }
    if (
      file.startsWith('src/') &&
      (file.endsWith('.ts') || file.endsWith('.html') || file.endsWith('.css'))
    ) {
      const baseNoExt = file.replace(/\.(ts|html|css)$/, '');
      const candidateSpec = `${baseNoExt}.spec.ts`;
      if (existsSync(candidateSpec)) {
        specs.add(candidateSpec);
      }
    }
  }
  return Array.from(specs);
}

function getAllProjectSpecs(dir = 'src') {
  let results = [];
  if (!existsSync(dir)) return results;
  const list = readdirSync(dir);
  for (const file of list) {
    const fullPath = path.join(dir, file);
    const stat = statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getAllProjectSpecs(fullPath));
    } else if (file.endsWith('.spec.ts')) {
      results.push(fullPath.replaceAll('\\', '/'));
    }
  }
  return results;
}

function parseVitestSummary(output) {
  const plain = output.replace(/\u001b\[[0-9;]*m/g, '');
  const testFilesMatch = plain.match(
    /Test Files\s+([0-9]+\s+passed(?:\s*\([0-9]+\))?|[0-9]+\s+failed)/i,
  );
  const testsMatch = plain.match(/Tests\s+([0-9]+\s+passed(?:\s*\([0-9]+\))?|[0-9]+\s+failed)/i);
  const durationMatch = plain.match(/Duration\s+([0-9.]+(?:s|ms|m))/i);
  return {
    testFiles: testFilesMatch ? testFilesMatch[0].trim() : 'N/A',
    tests: testsMatch ? testsMatch[0].trim() : 'N/A',
    duration: durationMatch ? durationMatch[1].trim() : 'N/A',
  };
}

async function runPrProfile() {
  console.log(`\n======================================================`);
  console.log(`[PROFILE: ${config.name}] ${config.description}`);
  console.log(`Hardware Optimization: ${config.vitestWorkers} workers (Vitest)`);
  console.log(`======================================================\n`);

  const changed = getChangedFilesForPr();
  console.log(`[test-pr] Changed files detected: ${changed.length}`);

  const phaseResults = [];

  // Phase 1: Fast static validations on changed files
  console.log(`\n--- Phase 1: Fast Quality Gates (Changed Files) ---`);
  const fastGate = await runCommand('node', ['scripts/harness/check-fast.mjs', ...changed]);
  phaseResults.push({
    name: 'fast-quality-gates',
    code: fastGate.code,
    durationMs: fastGate.durationMs,
    filesChecked: changed.length,
  });

  if (fastGate.code !== 0) {
    return { success: false, phaseResults, testSummary: null, totalSpecs: 0 };
  }

  // Phase 2: Relevant specs
  const relevantSpecs = findSpecFilesFor(changed);
  console.log(`\n--- Phase 2: Targeted Unit Tests (${relevantSpecs.length} specs) ---`);
  let testSummary = null;

  if (relevantSpecs.length === 0) {
    console.log(`[test-pr] No related .spec.ts files found for the modified files.`);
    phaseResults.push({
      name: 'targeted-unit-tests',
      code: 0,
      durationMs: 0,
      specsCount: 0,
    });
  } else {
    for (const spec of relevantSpecs) {
      console.log(` - ${spec}`);
    }

    const ngArgs = ['test', '--watch=false', ...relevantSpecs.map(s => `--include=${s}`)];

    const testRun = await runCommand('npx', ['--no-install', 'ng', ...ngArgs], {
      env: {
        VITEST_MAX_WORKERS: String(config.vitestWorkers),
        NG_BUILD_MAX_WORKERS: String(config.ngBuildWorkers),
        VITE_CONFIG_NATIVE_IGNORE_WARNING: 'true',
      },
    });

    testSummary = parseVitestSummary(testRun.stdout + '\n' + testRun.stderr);
    phaseResults.push({
      name: 'targeted-unit-tests',
      code: testRun.code,
      durationMs: testRun.durationMs,
      specsCount: relevantSpecs.length,
      summary: testSummary,
    });

    if (testRun.code !== 0) {
      return { success: false, phaseResults, testSummary, totalSpecs: relevantSpecs.length };
    }
  }

  return { success: true, phaseResults, testSummary, totalSpecs: relevantSpecs.length };
}

async function runFullSuite(profileType) {
  console.log(`\n======================================================`);
  console.log(`[PROFILE: ${config.name}] ${config.description}`);
  console.log(
    `Hardware Optimization: ${config.vitestWorkers} workers (Vitest), ${config.ngBuildWorkers} workers (Angular)`,
  );
  console.log(`======================================================\n`);

  const phaseResults = [];

  // Stage 1: Quality Gates / Verification
  console.log(`\n--- Stage 1: Quality Gates & Verification ---`);
  const isAggressive = profileType === 'aggressive';

  if (isAggressive) {
    console.log(`[parallel] Launching independent static verification tasks concurrently...`);
    // Independent parallel tasks:
    // 1. ESLint (`ng lint` with cache)
    // 2. Stylelint (with cache)
    // 3. Prettier (`--check` with cache)
    // 4. Node harness validations
    const lintTask = runCommand('npx', [
      '--no-install',
      'ng',
      'lint',
      '--cache',
      '--cache-strategy=content',
      '--cache-location=node_modules/.cache/eslint',
    ]);

    const stylelintTask = runCommand('npx', [
      '--no-install',
      'stylelint',
      '--cache',
      '--cache-strategy',
      'content',
      '--cache-location',
      'node_modules/.cache/stylelint/.stylelintcache',
      'src/**/*.{css,scss}',
    ]);

    const prettierTask = runCommand('npx', [
      '--no-install',
      'prettier',
      '--check',
      '--cache',
      '--cache-location=node_modules/.cache/prettier/.prettiercache',
      '.',
    ]);

    const harnessChecksTask = (async () => {
      const checks = [
        ['overlay-focus', 'scripts/check-overlay-focus-coverage.mjs'],
        ['back-links', 'scripts/check-back-links.mjs'],
        ['tokens', 'scripts/harness/check-tokens.mjs'],
        ['ui-kit', 'scripts/harness/check-ui-kit-usage.mjs'],
        ['i18n', 'scripts/harness/check-i18n-literals.mjs'],
        ['commits', 'scripts/harness/check-commits.mjs'],
      ];
      for (const [name, script] of checks) {
        const res = await runCommand('node', [script]);
        if (res.code !== 0) {
          return { code: res.code, failedStep: name };
        }
      }
      return { code: 0 };
    })();

    const [lintRes, stylelintRes, prettierRes, harnessRes] = await Promise.all([
      lintTask,
      stylelintTask,
      prettierTask,
      harnessChecksTask,
    ]);

    const staticPassed =
      lintRes.code === 0 &&
      stylelintRes.code === 0 &&
      prettierRes.code === 0 &&
      harnessRes.code === 0;

    phaseResults.push({
      name: 'parallel-static-verification',
      code: staticPassed ? 0 : 1,
      details: {
        eslintCode: lintRes.code,
        stylelintCode: stylelintRes.code,
        prettierCode: prettierRes.code,
        harnessCode: harnessRes.code,
      },
    });

    if (!staticPassed) {
      console.error(`\n[${config.name}] Verification gate failed.`);
      return { success: false, phaseResults, testSummary: null, totalSpecs: 0 };
    }
  } else {
    // Balanced sequential verify
    console.log(`[balanced] Running verification (npm run verify)...`);
    const verifyRun = await runCommand('npm', ['run', 'verify']);
    phaseResults.push({
      name: 'verify',
      code: verifyRun.code,
      durationMs: verifyRun.durationMs,
    });

    if (verifyRun.code !== 0) {
      console.error(`\n[${config.name}] Verification gate failed.`);
      return { success: false, phaseResults, testSummary: null, totalSpecs: 0 };
    }
  }

  // Stage 2: Full Unit Test Suite Execution
  console.log(`\n--- Stage 2: Full Unit Test Suite ---`);
  const allSpecs = getAllProjectSpecs('src');
  console.log(`Discovered ${allSpecs.length} specs across the application.`);

  const testArgs = ['test', '--watch=false'];
  const testRun = await runCommand('npx', ['--no-install', 'ng', ...testArgs], {
    env: {
      VITEST_MAX_WORKERS: String(config.vitestWorkers),
      NG_BUILD_MAX_WORKERS: String(config.ngBuildWorkers),
      NODE_OPTIONS: '--max-old-space-size=4096',
      VITE_CONFIG_NATIVE_IGNORE_WARNING: 'true',
    },
  });

  const testSummary = parseVitestSummary(testRun.stdout + '\n' + testRun.stderr);
  phaseResults.push({
    name: 'unit-test-suite',
    code: testRun.code,
    durationMs: testRun.durationMs,
    specsCount: allSpecs.length,
    summary: testSummary,
  });

  return {
    success: testRun.code === 0,
    phaseResults,
    testSummary,
    totalSpecs: allSpecs.length,
  };
}

async function main() {
  const startedAt = new Date().toISOString();
  const startTime = Date.now();

  let outcome;
  if (profile === 'pr') {
    outcome = await runPrProfile();
  } else {
    outcome = await runFullSuite(profile);
  }

  const totalDurationMs = Date.now() - startTime;
  const totalSeconds = (totalDurationMs / 1000).toFixed(2);

  const report = {
    profile: config.name,
    timestamp: startedAt,
    durationSeconds: Number(totalSeconds),
    success: outcome.success,
    hardware: {
      cpu: 'Intel Core i5 11400f (6 cores, 12 threads)',
      ram: '16 GB',
      vitestWorkers: config.vitestWorkers,
      ngBuildWorkers: config.ngBuildWorkers,
    },
    totalSpecsRun: outcome.totalSpecs,
    testSummary: outcome.testSummary,
    phases: outcome.phaseResults,
  };

  await mkdir(outputDir, { recursive: true });
  const { format, resolveConfig } = await import('prettier');
  const prettierCfg = await resolveConfig(reportFile);
  const formattedJson = await format(JSON.stringify(report), {
    ...prettierCfg,
    parser: 'json',
  });
  await writeFile(reportFile, formattedJson, 'utf8');

  console.log(`\n======================================================`);
  console.log(`PROFILE EXECUTION SUMMARY: ${config.name}`);
  console.log(`Result:   ${outcome.success ? 'PASSED ✅' : 'FAILED ❌'}`);
  console.log(`Duration: ${totalSeconds}s`);
  console.log(`Specs:    ${outcome.totalSpecs}`);
  if (outcome.testSummary) {
    console.log(`Tests:    ${outcome.testSummary.tests}`);
    console.log(`Files:    ${outcome.testSummary.testFiles}`);
  }
  console.log(`Report:   evidence/test-profiles/${config.name}-last-run.json`);
  console.log(`======================================================\n`);

  if (!outcome.success) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
