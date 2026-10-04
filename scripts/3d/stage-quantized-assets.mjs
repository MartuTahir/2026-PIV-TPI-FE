import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, '..', '..');
const assetRoot = path.join(repositoryRoot, 'src', 'assets');
const reportPath = path.join(
  repositoryRoot,
  'docs',
  'performance',
  'evidence',
  't-08-3',
  'run-report.json',
);
const generatedRoot = path.join(
  repositoryRoot,
  'docs',
  'performance',
  'evidence',
  't-08-4',
  'generated',
);
const backupRoot = path.join(generatedRoot, 'originals');
const statePath = path.join(generatedRoot, 'asset-swap-state.json');
const expectedModelCount = 115;
const expectedQuantizedCount = 37;

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function toRepositoryPath(absolutePath) {
  const relativePath = path.relative(repositoryRoot, absolutePath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    throw new Error(`Path escapes repository root: ${absolutePath}`);
  }
  return relativePath.replaceAll('\\', '/');
}

function assertInside(parent, child, label) {
  const relativePath = path.relative(parent, child);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath) || relativePath === '') {
    throw new Error(`${label} is outside the controlled directory: ${child}`);
  }
}

async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch (error) {
    if (error?.code === 'ENOENT') return false;
    throw error;
  }
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

async function hashFile(filePath) {
  return sha256(await readFile(filePath));
}

async function assertRegularFile(filePath, label) {
  const fileStat = await stat(filePath);
  if (!fileStat.isFile()) throw new Error(`${label} is not a regular file: ${filePath}`);
}

async function writeState(state) {
  await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

function sourcePathFor(model) {
  const sourcePath = path.resolve(repositoryRoot, model.model);
  assertInside(assetRoot, sourcePath, 'Production asset');
  return sourcePath;
}

function backupPathFor(model) {
  const sourcePath = sourcePathFor(model);
  const relativePath = path.relative(assetRoot, sourcePath);
  const backupPath = path.join(backupRoot, relativePath);
  assertInside(backupRoot, backupPath, 'Backup asset');
  return backupPath;
}

function outputPathFor(model) {
  if (!model.output) throw new Error(`Missing generated output path for ${model.model}`);
  const outputPath = path.resolve(repositoryRoot, model.output);
  const expectedRoot = path.join(
    repositoryRoot,
    'docs',
    'performance',
    'evidence',
    't-08-3',
    'generated',
  );
  assertInside(expectedRoot, outputPath, 'Generated T-08.3 output');
  return outputPath;
}

async function loadReport() {
  const report = await readJson(reportPath);
  if (report.models.length !== expectedModelCount) {
    throw new Error(`Expected ${expectedModelCount} report models, found ${report.models.length}`);
  }
  const quantized = report.models.filter(model => model.action === 'quantize');
  if (quantized.length !== expectedQuantizedCount) {
    throw new Error(
      `Expected ${expectedQuantizedCount} quantized models, found ${quantized.length}`,
    );
  }
  return { report, quantized };
}

async function auditAssets(report, expectedHashes) {
  const mismatches = [];
  for (const model of report.models) {
    const actual = await hashFile(sourcePathFor(model));
    const expected = expectedHashes.get(model.model);
    if (actual !== expected) mismatches.push({ model: model.model, expected, actual });
  }
  return mismatches;
}

async function buildApplyPlan(quantized) {
  const plan = [];
  const sourcePaths = new Set();
  const backupPaths = new Set();
  for (const model of quantized) {
    const sourcePath = sourcePathFor(model);
    const backupPath = backupPathFor(model);
    const outputPath = outputPathFor(model);
    if (sourcePaths.has(sourcePath) || backupPaths.has(backupPath)) {
      throw new Error(`Duplicate apply path for ${model.model}`);
    }
    sourcePaths.add(sourcePath);
    backupPaths.add(backupPath);
    await assertRegularFile(sourcePath, 'Production asset');
    await assertRegularFile(outputPath, 'Generated T-08.3 output');
    const outputHash = await hashFile(outputPath);
    if (outputHash !== model.outputSha256) {
      throw new Error(`Generated output hash mismatch: ${model.output}`);
    }
    plan.push({
      model,
      sourcePath,
      backupPath,
      outputPath,
      stateEntry: {
        model: model.model,
        backup: toRepositoryPath(backupPath),
        originalSha256: model.originalSha256,
        outputSha256: model.outputSha256,
      },
    });
  }
  return plan;
}

async function prepareBackups(plan) {
  await mkdir(backupRoot, { recursive: true });
  for (const item of plan) {
    await mkdir(path.dirname(item.backupPath), { recursive: true });
    await copyFile(item.sourcePath, item.backupPath);
  }
  for (const item of plan) {
    await assertRegularFile(item.backupPath, 'Backup asset');
    if ((await hashFile(item.backupPath)) !== item.model.originalSha256) {
      throw new Error(`Backup verification failed: ${toRepositoryPath(item.backupPath)}`);
    }
  }
}

async function restoreFromState(report, quantized, state) {
  const stateByModel = new Map(state.entries.map(entry => [entry.model, entry]));
  const restorePlan = [];
  for (const model of quantized) {
    const entry = stateByModel.get(model.model);
    if (!entry) throw new Error(`Missing restore entry for ${model.model}`);
    const sourcePath = sourcePathFor(model);
    const backupPath = path.resolve(repositoryRoot, entry.backup);
    assertInside(backupRoot, backupPath, 'Backup asset');
    await assertRegularFile(backupPath, 'Backup asset');
    if ((await hashFile(backupPath)) !== model.originalSha256) {
      throw new Error(`Backup hash mismatch: ${entry.backup}`);
    }
    restorePlan.push({ model, sourcePath, backupPath });
  }

  for (const item of restorePlan) {
    await copyFile(item.backupPath, item.sourcePath);
    if ((await hashFile(item.sourcePath)) !== item.model.originalSha256) {
      throw new Error(`Restore verification failed: ${item.model.model}`);
    }
  }

  const originalHashes = new Map(report.models.map(model => [model.model, model.originalSha256]));
  const restoredMismatches = await auditAssets(report, originalHashes);
  if (restoredMismatches.length > 0) {
    throw new Error(`Hash mismatch after restore: ${JSON.stringify(restoredMismatches)}`);
  }
  state.status = 'restored';
  state.restoredAt = new Date().toISOString();
  state.originalsUnchanged = true;
  await writeState(state);
}

async function apply({ failAfterReplacements = null } = {}) {
  const { report, quantized } = await loadReport();
  if (await exists(statePath)) {
    const state = await readJson(statePath);
    if (['applying', 'applied', 'rollback-failed'].includes(state.status)) {
      throw new Error('Quantized assets are already applied. Restore them before applying again.');
    }
  }

  const originalHashes = new Map(report.models.map(model => [model.model, model.originalSha256]));
  const initialMismatches = await auditAssets(report, originalHashes);
  if (initialMismatches.length > 0) {
    throw new Error(`Original hash mismatch before apply: ${JSON.stringify(initialMismatches)}`);
  }

  // Preflight every path and output before creating backups or mutating production assets.
  const plan = await buildApplyPlan(quantized);
  await prepareBackups(plan);
  const state = {
    status: 'applying',
    startedAt: new Date().toISOString(),
    inventorySha256: report.inventorySha256,
    plannedReplacements: plan.length,
    completedReplacements: 0,
    untouched: report.models.length - plan.length,
    entries: plan.map(item => item.stateEntry),
  };
  // Persist the complete restore plan before the first replacement.
  await writeState(state);

  try {
    let replacementsCompleted = 0;
    for (const item of plan) {
      await copyFile(item.outputPath, item.sourcePath);
      if ((await hashFile(item.sourcePath)) !== item.model.outputSha256) {
        throw new Error(`Temporary replacement verification failed: ${item.model.model}`);
      }
      replacementsCompleted += 1;
      state.completedReplacements = replacementsCompleted;
      if (failAfterReplacements === replacementsCompleted) {
        throw new Error(`Injected apply failure after ${replacementsCompleted} replacements`);
      }
    }

    const expectedAppliedHashes = new Map(
      report.models.map(model => [
        model.model,
        model.action === 'quantize' ? model.outputSha256 : model.originalSha256,
      ]),
    );
    const appliedMismatches = await auditAssets(report, expectedAppliedHashes);
    if (appliedMismatches.length > 0) {
      throw new Error(`Hash mismatch after apply: ${JSON.stringify(appliedMismatches)}`);
    }

    state.status = 'applied';
    state.appliedAt = new Date().toISOString();
    await writeState(state);
    console.log(JSON.stringify({ status: state.status, replaced: 37, untouched: 78 }));
  } catch (applyError) {
    try {
      await restoreFromState(report, quantized, state);
    } catch (rollbackError) {
      state.status = 'rollback-failed';
      state.applyError = applyError.message;
      state.rollbackError = rollbackError.message;
      await writeState(state).catch(() => undefined);
      throw new Error(
        `Apply failed: ${applyError.message}. Automatic rollback also failed: ${rollbackError.message}. Run restore immediately.`,
      );
    }
    throw new Error(`Apply failed: ${applyError.message}. Automatic rollback succeeded.`);
  }
}

async function restore() {
  const { report, quantized } = await loadReport();
  if (!(await exists(statePath))) throw new Error('No asset swap state exists to restore.');
  const state = await readJson(statePath);
  if (!['applying', 'applied', 'rollback-failed'].includes(state.status)) {
    throw new Error(`Asset swap state is ${state.status}, not active.`);
  }

  if (state.status === 'applied') {
    const expectedAppliedHashes = new Map(
      report.models.map(model => [
        model.model,
        model.action === 'quantize' ? model.outputSha256 : model.originalSha256,
      ]),
    );
    const appliedMismatches = await auditAssets(report, expectedAppliedHashes);
    if (appliedMismatches.length > 0) {
      throw new Error(
        `Temporary assets changed unexpectedly: ${JSON.stringify(appliedMismatches)}`,
      );
    }
  }

  await restoreFromState(report, quantized, state);
  console.log(JSON.stringify({ status: state.status, restored: 37, verifiedOriginals: 115 }));
}

async function simulatePartialFailure() {
  const failAfterReplacements = 3;
  let observedError;
  try {
    await apply({ failAfterReplacements });
  } catch (error) {
    observedError = error;
  }
  if (!observedError?.message.includes('Automatic rollback succeeded')) {
    throw observedError ?? new Error('The controlled apply failure was not triggered.');
  }

  const { report } = await loadReport();
  const originalHashes = new Map(report.models.map(model => [model.model, model.originalSha256]));
  const originalMismatches = await auditAssets(report, originalHashes);
  const state = await readJson(statePath);
  if (state.status !== 'restored' || originalMismatches.length > 0) {
    throw new Error(
      `Controlled rollback verification failed: ${JSON.stringify({ state: state.status, originalMismatches })}`,
    );
  }
  console.log(
    JSON.stringify(
      {
        simulation: 'partial-apply-failure',
        failedAfterReplacements: failAfterReplacements,
        plannedReplacements: state.plannedReplacements,
        completedReplacements: state.completedReplacements,
        automaticRollback: 'succeeded',
        state: state.status,
        verifiedOriginals: report.models.length,
        originalMismatches,
      },
      null,
      2,
    ),
  );
}

async function status() {
  const { report } = await loadReport();
  const originalHashes = new Map(report.models.map(model => [model.model, model.originalSha256]));
  const originalMismatches = await auditAssets(report, originalHashes);
  const state = (await exists(statePath)) ? await readJson(statePath) : null;
  console.log(
    JSON.stringify(
      {
        state: state?.status ?? 'not-applied',
        originalMatches: report.models.length - originalMismatches.length,
        originalMismatches,
      },
      null,
      2,
    ),
  );
}

const command = process.argv[2];
if (!['apply', 'restore', 'status', 'simulate-partial-failure'].includes(command)) {
  throw new Error(
    'Usage: node scripts/3d/stage-quantized-assets.mjs <apply|restore|status|simulate-partial-failure>',
  );
}
if (command === 'apply') await apply();
if (command === 'restore') await restore();
if (command === 'status') await status();
if (command === 'simulate-partial-failure') await simulatePartialFailure();
