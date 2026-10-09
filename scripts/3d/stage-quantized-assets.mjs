import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertContext,
  assertRun,
  assertRunArtifact,
  appliedHashes,
  hashFile,
  hashJson,
  inside,
  loadRunReport,
  noSymlinks,
  readJson,
  relative,
  verifyCorpus,
  writeStateAtomic,
} from './corpus-contract.mjs';
import { scope as defaultScope } from './optimize-glb-corpus.mjs';

export async function stageAssets(
  command,
  scope = defaultScope,
  { failAfterReplacements = null } = {},
) {
  await assertRun(scope);
  const statePath = path.join(scope.runRoot, 'asset-swap-state.json');
  const backupRoot = path.join(scope.runRoot, 'originals');
  const lockPath = path.join(scope.root, 'scripts/3d/generated/active-swap.json');
  const originals = new Map(scope.manifest.models);
  const readState = async () => readJson(statePath);
  const persist = async state => {
    await assertRunArtifact(scope, statePath, JSON.stringify(state));
    await noSymlinks(scope.root, statePath + '.tmp');
    await writeStateAtomic(statePath, state);
  };
  async function ownsLock() {
    assertContext(await readJson(lockPath), scope);
  }
  async function releaseLock() {
    await ownsLock();
    await rm(lockPath);
  }
  async function restoreState(state) {
    assertContext(state.context, scope);
    if (!Array.isArray(state.entries) || state.entries.length !== state.plannedReplacements) {
      throw new Error('Invalid recovery plan');
    }
    const seen = new Set();
    // Preflight ALL backup hashes/paths before attempting recovery.
    for (const entry of state.entries) {
      if (seen.has(entry.model) || originals.get(entry.model) !== entry.originalSha256) {
        throw new Error(`Invalid recovery model: ${entry.model}`);
      }
      seen.add(entry.model);
      const expectedBackup = path.join(backupRoot, entry.model.slice('src/assets/'.length));
      if (entry.backup !== relative(scope.root, expectedBackup))
        throw new Error('Invalid backup path');
      await noSymlinks(scope.root, expectedBackup);
      await noSymlinks(scope.root, inside(scope.root, entry.model));
      if ((await hashFile(expectedBackup)) !== entry.originalSha256) {
        throw new Error(`Backup hash mismatch: ${entry.model}`);
      }
    }
    state.status = 'restoring';
    // The original recovery plan is already durable. A failed progress update must
    // not prevent copying the verified backups (e.g. a full generated-artifact disk).
    await persist(state).catch(() => undefined);
    for (const entry of state.entries) {
      await copyFile(inside(scope.root, entry.backup), inside(scope.root, entry.model));
    }
    const verified = await verifyCorpus(scope);
    state.status = 'restored';
    state.verifiedOriginals = verified.count;
    await persist(state);
    await releaseLock();
    return state;
  }

  if (command === 'status') {
    const state = await readState().catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (state) assertContext(state.context, scope);
    if (state?.status === 'applied') {
      await ownsLock();
      const hashes = new Map(originals);
      for (const entry of state.entries) hashes.set(entry.model, entry.outputSha256);
      const inventory = await verifyCorpus(scope, { hashes });
      return {
        status: 'applied',
        verifiedModels: inventory.count,
        replaced: state.completedReplacements,
      };
    }
    const inventory = await verifyCorpus(scope);
    return { status: 'originals-intact', verifiedOriginals: inventory.count };
  }
  if (command === 'restore') {
    await ownsLock();
    let state;
    try {
      state = await readState();
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      // A crash before the recovery state was written cannot have mutated assets.
      const verified = await verifyCorpus(scope);
      await releaseLock();
      return { status: 'restored', verifiedOriginals: verified.count };
    }
    return restoreState(state);
  }
  if (!['apply', 'simulate-partial-failure'].includes(command))
    throw new Error('Invalid stage command');

  const report = await loadRunReport(scope);
  await verifyCorpus(scope);
  const quantized = report.models.filter(model => model.action === 'quantize');
  if (!quantized.length) throw new Error('No quantization candidates in report');
  const plan = quantized.map(model => ({
    model: model.model,
    originalSha256: model.originalSha256,
    outputSha256: model.outputSha256,
    output: model.output,
    backup: relative(scope.root, path.join(backupRoot, model.model.slice('src/assets/'.length))),
  }));
  for (const entry of plan) {
    await noSymlinks(scope.root, inside(scope.root, entry.backup));
    await noSymlinks(scope.root, inside(scope.root, entry.model));
  }
  // Global, exclusive lock: different run IDs cannot stage over one another.
  await noSymlinks(scope.root, lockPath);
  await writeFile(lockPath, JSON.stringify(scope.context) + '\n', { flag: 'wx' });
  const state = {
    context: scope.context,
    reportSha256: hashJson(report),
    status: 'preflight',
    plannedReplacements: plan.length,
    completedReplacements: 0,
    untouched: originals.size - plan.length,
    entries: plan,
  };
  let recoveryPersisted = false;
  try {
    await mkdir(backupRoot, { recursive: true });
    for (const entry of plan) {
      const backup = inside(scope.root, entry.backup);
      await mkdir(path.dirname(backup), { recursive: true });
      await copyFile(inside(scope.root, entry.model), backup);
      if ((await hashFile(backup)) !== entry.originalSha256)
        throw new Error(`Backup verification failed: ${entry.model}`);
    }
    // Recheck all sources/outputs immediately before persisting the recovery plan.
    await verifyCorpus(scope);
    await loadRunReport(scope);
    state.status = 'applying';
    await persist(state);
    recoveryPersisted = true;
    const failurePoint =
      command === 'simulate-partial-failure' ? Math.min(3, plan.length) : failAfterReplacements;
    for (const entry of plan) {
      await copyFile(inside(scope.root, entry.output), inside(scope.root, entry.model));
      if ((await hashFile(inside(scope.root, entry.model))) !== entry.outputSha256) {
        throw new Error(`Replacement hash mismatch: ${entry.model}`);
      }
      state.completedReplacements += 1;
      await persist(state);
      if (state.completedReplacements === failurePoint) {
        throw new Error(`Injected apply failure after ${failurePoint} replacements`);
      }
    }
    await verifyCorpus(scope, { hashes: appliedHashes(report) });
    state.status = 'applied';
    await persist(state);
    return {
      status: state.status,
      replaced: state.completedReplacements,
      untouched: state.untouched,
    };
  } catch (error) {
    if (!recoveryPersisted) {
      await releaseLock();
      throw error;
    }
    try {
      await restoreState(state);
    } catch (rollbackError) {
      state.status = 'rollback-failed';
      await persist(state).catch(() => undefined);
      throw new Error(
        `Apply failed: ${error.message}. Rollback failed: ${rollbackError.message}. Run restore with the same --run-id.`,
      );
    }
    if (
      command === 'simulate-partial-failure' &&
      error.message.startsWith('Injected apply failure')
    ) {
      return { ...state, automaticRollback: 'succeeded' };
    }
    throw new Error(`Apply failed: ${error.message}. Automatic rollback succeeded.`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await stageAssets(process.argv[2]);
  console.log(JSON.stringify(result, null, 2));
}
