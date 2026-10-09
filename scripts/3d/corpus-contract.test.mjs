import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
  symlink,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { createServer } from 'node:http';
import {
  appliedHashes,
  assertContext,
  assertRunArtifact,
  createContext,
  digest,
  expectedOutput,
  hashFile,
  hashJson,
  initializeRun,
  loadRunReport,
  readJson,
  relative,
  validateManifest,
  verifyCorpus,
  verifyServedCorpus,
} from './corpus-contract.mjs';
import { analyzeCorpus, configurationSha256, scope } from './optimize-glb-corpus.mjs';
import { stageAssets } from './stage-quantized-assets.mjs';
import { measurementPreflight } from './measure-world-performance.mjs';
import { isolatedOutputRoutes } from './validate-frontend-glb.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const json = value => JSON.stringify(value) + '\n';
const save = async (file, value) => {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, value);
};

// Synthetic bytes deliberately test orchestration, NOT optimizer/visual validity.
// All mutation tests operate exclusively in a freshly created OS temporary directory.
async function fixture(t, { realOriginals = false } = {}) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ht08-corpus-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const manifest = structuredClone(scope.manifest);
  for (const entry of manifest.models) {
    const bytes = realOriginals ? await readFile(path.join(root, entry[0])) : Buffer.from(entry[0]);
    entry[1] = digest(bytes);
    await save(path.join(directory, entry[0]), bytes);
  }
  await save(path.join(directory, 'scripts/3d/corpus-manifest.json'), json(manifest));
  await save(
    path.join(directory, 'scripts/3d/gltf-transform.config.mjs'),
    '// fixture configuration\n',
  );
  const context = await createContext(directory, configurationSha256, 'test-run');
  await initializeRun(context);
  const currentAnalysis = await analyzeCorpus();
  const classifications = new Map(currentAnalysis.models.map(model => [model.model, model.action]));
  const analysis = {
    configurationSha256,
    context: context.context,
    models: manifest.models.map(([model, sha256]) => ({
      model,
      sha256,
      action: classifications.get(model),
    })),
  };
  const report = {
    configurationSha256,
    context: context.context,
    analysisSha256: hashJson(analysis),
    models: analysis.models.map(model => ({
      model: model.model,
      action: model.action,
      originalSha256: model.sha256,
      output: null,
      outputSha256: null,
      status: 'skipped',
    })),
  };
  for (const model of report.models.filter(model => model.action === 'quantize')) {
    const bytes = Buffer.from('simulated output: ' + model.model);
    model.output = relative(directory, expectedOutput(context, model.model));
    model.outputSha256 = digest(bytes);
    model.status = 'generated';
    model.validator = { errors: 0 };
    model.loader = { original: { loaded: true }, output: { loaded: true } };
    model.structuralChecks = {
      boundsCenterPreserved: true,
      boundsSizePreserved: true,
      effectiveScalePreserved: true,
    };
    await save(path.join(directory, model.output), bytes);
  }
  await save(path.join(context.runRoot, 'corpus-analysis.json'), json(analysis));
  const reportPath = path.join(context.runRoot, 'run-report.json');
  await save(reportPath, json(report));
  return { scope: context, report, reportPath, directory };
}

test('actual approved corpus: 110 exact paths/hashes and 34 unchanged candidates', async () => {
  assert.equal((await verifyCorpus(scope)).count, 110);
  const analysis = await analyzeCorpus();
  const counts = {};
  for (const model of analysis.models) counts[model.action] = (counts[model.action] ?? 0) + 1;
  assert.deepEqual(counts, { 'manual-review': 64, quantize: 34, 'skip-texture-dominated': 12 });
  const historical = await readJson(
    path.join(root, 'docs/performance/evidence/t-08-3-1/run-report.json'),
  );
  assert.equal(configurationSha256, historical.configurationSha256);
  for (const model of analysis.models) {
    const previous = historical.models.find(item => item.model === model.model);
    assert.equal(model.sha256, previous.originalSha256);
    assert.equal(model.action, previous.action);
  }
});

test('missing, additional, modified and same-count replacement are rejected', async t => {
  const { scope: current, directory } = await fixture(t);
  const first = path.join(directory, current.manifest.models[0][0]);
  const original = await readFile(first);
  await rm(first);
  await assert.rejects(verifyCorpus(current), /missing/);
  await writeFile(first, original);
  const extra = path.join(directory, 'src/assets/unapproved.glb');
  await writeFile(extra, 'unexpected');
  await assert.rejects(verifyCorpus(current), /additional/);
  await rm(extra);
  await writeFile(first, 'modified');
  await assert.rejects(verifyCorpus(current), /hash mismatch/);
  await writeFile(first, original);
  await rename(first, extra);
  await assert.rejects(verifyCorpus(current), /paths mismatch/);
});

test('swapping two files while keeping all 110 paths is rejected', async t => {
  const { scope: current, directory } = await fixture(t);
  const files = current.manifest.models.slice(0, 2).map(([model]) => path.join(directory, model));
  const bytes = await Promise.all(files.map(file => readFile(file)));
  await writeFile(files[0], bytes[1]);
  await writeFile(files[1], bytes[0]);
  await assert.rejects(verifyCorpus(current), /hash mismatch/);
});

test('duplicate paths, invalid hashes and traversal in a manifest are rejected', () => {
  const duplicate = structuredClone(scope.manifest);
  duplicate.models.push(duplicate.models[0]);
  assert.throws(() => validateManifest(duplicate), /Duplicate/);
  const invalid = structuredClone(scope.manifest);
  invalid.models[0][1] = 'bad hash';
  assert.throws(() => validateManifest(invalid), /path\/hash/);
  invalid.models[0] = ['src/assets/../outside.glb', 'a'.repeat(64)];
  assert.throws(() => validateManifest(invalid), /path\/hash/);
});

test('incorrect well-formed manifest hash is rejected against bytes', async t => {
  const { scope: current } = await fixture(t);
  current.manifest.models[0][1] = '0'.repeat(64);
  await assert.rejects(verifyCorpus(current), /hash mismatch/);
});

test('another corpus, configuration, config file or run is rejected', async t => {
  const { scope: current, report, reportPath } = await fixture(t);
  for (const key of Object.keys(current.context)) {
    const altered = structuredClone(report);
    altered.context[key] = 'other';
    await writeFile(reportPath, json(altered));
    await assert.rejects(loadRunReport(current), /mismatch/);
  }
});

test('duplicate report models, tampered analysis, skipped outputs and foreign paths fail', async t => {
  const { scope: current, report, reportPath } = await fixture(t);
  const duplicate = structuredClone(report);
  duplicate.models[1] = duplicate.models[0];
  await writeFile(reportPath, json(duplicate));
  await assert.rejects(loadRunReport(current), /Duplicate/);
  const invalid = structuredClone(report);
  invalid.analysisSha256 = '0'.repeat(64);
  await writeFile(reportPath, json(invalid));
  await assert.rejects(loadRunReport(current), /analysis hash/);
  const foreign = structuredClone(report);
  foreign.models.find(model => model.action === 'quantize').output =
    'docs/performance/evidence/old.glb';
  await writeFile(reportPath, json(foreign));
  await assert.rejects(loadRunReport(current), /Invalid or unsuccessful/);
  const skipped = structuredClone(report);
  skipped.models.find(model => model.action !== 'quantize').output = 'unexpected.glb';
  await writeFile(reportPath, json(skipped));
  await assert.rejects(loadRunReport(current), /Unexpected skipped output/);
});

test('output corruption fails preflight before any original is touched', async t => {
  const { scope: current, report, directory } = await fixture(t);
  const candidate = report.models.filter(model => model.action === 'quantize')[3];
  await writeFile(path.join(directory, candidate.output), 'corruption');
  await assert.rejects(stageAssets('apply', current), /Output hash mismatch/);
  assert.equal((await verifyCorpus(current)).count, 110);
  await assert.rejects(readFile(path.join(current.runRoot, 'asset-swap-state.json')), /ENOENT/);
});

test('partial failure restores 110 real original copies by hash; normal apply/restore also passes', async t => {
  const { scope: current, report, directory } = await fixture(t, { realOriginals: true });
  const result = await stageAssets('simulate-partial-failure', current);
  assert.equal(result.plannedReplacements, 34);
  assert.equal(result.completedReplacements, 3);
  assert.equal(result.automaticRollback, 'succeeded');
  assert.equal((await verifyCorpus(current)).count, 110);
  const applied = await stageAssets('apply', current);
  assert.equal(applied.replaced, 34);
  assert.equal(applied.untouched, 76);
  assert.equal((await stageAssets('status', current)).status, 'applied');
  assert.equal((await verifyCorpus(current, { hashes: appliedHashes(report) })).count, 110);
  await assert.rejects(stageAssets('apply', current));
  // Recovery must not depend on the report or generated outputs still existing.
  await rm(path.join(current.runRoot, 'run-report.json'));
  await rm(path.join(directory, report.models.find(model => model.action === 'quantize').output));
  const restored = await stageAssets('restore', current);
  assert.equal(restored.verifiedOriginals, 110);
  assert.equal((await stageAssets('status', current)).verifiedOriginals, 110);
  assert.equal((await verifyCorpus(current)).count, 110);
});

test('corrupted backup fails restore before copying any backup', async t => {
  const { scope: current, directory } = await fixture(t);
  await stageAssets('apply', current);
  const state = await readJson(path.join(current.runRoot, 'asset-swap-state.json'));
  const first = path.join(directory, state.entries[0].model);
  const before = await hashFile(first);
  await writeFile(path.join(directory, state.entries[3].backup), 'corrupted backup');
  await assert.rejects(stageAssets('restore', current), /Backup hash mismatch/);
  assert.equal(await hashFile(first), before);
});

test('run directory cannot be reused and cross-run staging lock is enforced', async t => {
  const { scope: current, directory } = await fixture(t);
  await assert.rejects(initializeRun(current), /EEXIST/);
  await writeFile(
    path.join(directory, 'scripts/3d/generated/active-swap.json'),
    json({ ...current.context, runId: 'other' }),
  );
  await assert.rejects(stageAssets('apply', current), /EEXIST/);
  assert.equal((await verifyCorpus(current)).count, 110);
  await assert.rejects(stageAssets('restore', current), /mismatch/);
});

test('measurement accepts exact built mix and rejects stale built bytes at equal count', async t => {
  const { scope: current, report, directory } = await fixture(t);
  for (const model of report.models) {
    const destination = path.join(directory, 'dist/app/browser', model.model.slice('src/'.length));
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(directory, model.output ?? model.model), destination);
  }
  const result = await measurementPreflight(current);
  assert.equal(result.originalGlbs.count, 110);
  assert.equal(result.optimizedGlbs.count, 110);
  const candidate = report.models.find(model => model.action === 'quantize');
  await copyFile(
    path.join(directory, candidate.model),
    path.join(directory, 'dist/app/browser', candidate.model.slice('src/'.length)),
  );
  await assert.rejects(measurementPreflight(current), /hash mismatch/);
});

async function snapshot(directory) {
  const files = {};
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) Object.assign(files, await snapshot(file));
    else files[relative(root, file)] = await hashFile(file);
  }
  return files;
}

test('dry-run writes nothing; historical evidence and configuration remain byte-identical', async () => {
  const directories = ['src/assets', 'docs/performance/evidence', 'scripts/3d'];
  const before = await Promise.all(
    directories.map(directory => snapshot(path.join(root, directory))),
  );
  const output = execFileSync(
    process.execPath,
    ['scripts/3d/optimize-glb-corpus.mjs', 'dry-run', '--run-id', 'read-only-test'],
    { cwd: root, encoding: 'utf8' },
  );
  assert.match(output, /110 GLB/);
  assert.match(output, /"quantize":34/);
  const after = await Promise.all(
    directories.map(directory => snapshot(path.join(root, directory))),
  );
  assert.deepEqual(after, before);
  const historicalFiles = execFileSync(
    'git',
    ['ls-files', 'docs/performance/evidence', 'scripts/3d/gltf-transform.config.mjs'],
    { cwd: root, encoding: 'utf8' },
  )
    .trim()
    .split(/\r?\n/);
  for (const file of historicalFiles) {
    const baseline = execFileSync('git', ['show', 'HEAD:' + file], {
      cwd: root,
      maxBuffer: 16 * 1024 * 1024,
    });
    const actual = await readFile(path.join(root, file));
    // Git checkout may use CRLF for text; binary assets must be byte-identical.
    if (/\.(json|md|mjs|html)$/.test(file) || file.endsWith('.gitignore')) {
      assert.equal(
        actual.toString().replaceAll('\r\n', '\n'),
        baseline.toString().replaceAll('\r\n', '\n'),
        file,
      );
    } else assert.deepEqual(actual, baseline, file);
  }
});

test('gallery attribution simulation remains read-only and separates Space', () => {
  const output = execFileSync(
    process.execPath,
    ['scripts/3d/validate-frontend-glb.mjs', 'simulate-gallery-attribution'],
    { cwd: root, encoding: 'utf8' },
  );
  assert.match(output, /gallery events remain separate from Space/);
});

test('context equality checks every identity field', () => {
  assert.doesNotThrow(() => assertContext(scope.context, scope));
  assert.throws(() => assertContext({ ...scope.context, runId: 'other' }, scope), /runId/);
});

test('isolated harness mappings redirect historical paths only into the selected run', async t => {
  const { scope: current, report } = await fixture(t);
  const routes = isolatedOutputRoutes(report);
  assert.equal(Object.keys(routes).length, 34);
  for (const model of report.models.filter(model => model.action === 'quantize')) {
    const historical =
      '/docs/performance/evidence/t-08-3/generated/' +
      model.model.slice('src/assets/'.length).replace(/\.glb$/, '.quantized.glb');
    assert.equal(
      routes[historical],
      '/' + relative(current.root, expectedOutput(current, model.model)),
    );
  }
});

test('top-level report configuration and failed structural checks are rejected', async t => {
  const { scope: current, report, reportPath } = await fixture(t);
  const other = structuredClone(report);
  other.configurationSha256 = 'another-configuration';
  await writeFile(reportPath, json(other));
  await assert.rejects(loadRunReport(current), /configuration mismatch/);
  const failed = structuredClone(report);
  failed.models.find(model => model.action === 'quantize').structuralChecks.trianglesEqual = false;
  await writeFile(reportPath, json(failed));
  await assert.rejects(loadRunReport(current), /Invalid or unsuccessful/);
});

test('HTTP corpus preflight rejects missing or changed served assets', async t => {
  const { scope: current, directory } = await fixture(t);
  let mode = 'valid';
  const server = createServer(async (request, response) => {
    if (mode === 'missing') {
      response.writeHead(404);
      response.end();
      return;
    }
    const file = path.join(
      directory,
      'src',
      decodeURIComponent(new URL(request.url, 'http://localhost').pathname),
    );
    response.end(mode === 'changed' ? 'wrong model' : await readFile(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(
    () =>
      new Promise(resolve => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  );
  const url = 'http://127.0.0.1:' + server.address().port;
  await verifyServedCorpus(current, undefined, url);
  mode = 'changed';
  await assert.rejects(verifyServedCorpus(current, undefined, url), /hash mismatch/);
  mode = 'missing';
  await assert.rejects(verifyServedCorpus(current, undefined, url), /HTTP 404/);
});

test('failed recovery-state progress writes do not prevent restoring originals', async t => {
  const { scope: current, directory } = await fixture(t);
  await stageAssets('apply', current);
  const temporaryState = path.join(current.runRoot, 'asset-swap-state.json.tmp');
  await mkdir(temporaryState);
  // Both progress and final state writes fail. The actual recovery must still run.
  await assert.rejects(stageAssets('restore', current), /EISDIR|EPERM|EACCES/);
  assert.equal((await verifyCorpus(current)).count, current.manifest.models.length);
  assertContext(
    await readJson(path.join(directory, 'scripts/3d/generated/active-swap.json')),
    current,
  );
  // Once the write obstruction is removed, the retained plan can finish normally.
  await rm(temporaryState, { recursive: true });
  const result = await stageAssets('restore', current);
  assert.equal(result.verifiedOriginals, current.manifest.models.length);
});

test('artifact writes reject historical destinations, symlinks and oversized JSON', async t => {
  const { scope: current, directory } = await fixture(t);
  const historicalRoot = path.join(directory, 'docs/performance/evidence');
  const historicalFile = path.join(historicalRoot, 'preserved.json');
  await save(historicalFile, '{"historical":true}\n');
  const before = await hashFile(historicalFile);
  await assert.rejects(assertRunArtifact(current, historicalFile, '{}'), /escapes/);
  const linked = path.join(current.runRoot, 'linked');
  await symlink(historicalRoot, linked, process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(
    assertRunArtifact(current, path.join(linked, 'preserved.json'), '{}'),
    /Symbolic link/,
  );
  const output = path.join(current.runRoot, 'new-report.json');
  await assert.rejects(
    assertRunArtifact(current, output, json({ data: 'x'.repeat(1024 * 1024) })),
    /over 1 MiB/,
  );
  await assertRunArtifact(current, output, '{"compact":true}\n');
  assert.equal(await hashFile(historicalFile), before);
  await assert.rejects(readFile(output), /ENOENT/);
});
