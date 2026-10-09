import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const digest = value => createHash('sha256').update(value).digest('hex');
export const hashJson = value => digest(JSON.stringify(value));
export const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
export const hashFile = async file => digest(await readFile(file));
export const relative = (root, file) => path.relative(root, file).replaceAll('\\', '/');

export function inside(root, relativePath) {
  if (typeof relativePath !== 'string' || relativePath.includes('\\')) {
    throw new Error(`Invalid relative path: ${relativePath}`);
  }
  const result = path.resolve(root, relativePath);
  const local = path.relative(root, result);
  if (!local || local.startsWith('..') || path.isAbsolute(local)) {
    throw new Error(`Path escapes controlled root: ${relativePath}`);
  }
  return result;
}

export async function noSymlinks(root, file) {
  const local = relative(root, file);
  inside(root, local);
  let current = root;
  for (const part of local.split('/')) {
    current = path.join(current, part);
    try {
      if ((await lstat(current)).isSymbolicLink()) {
        throw new Error(`Symbolic link is not allowed: ${current}`);
      }
    } catch (error) {
      if (error.code === 'ENOENT') return;
      throw error;
    }
  }
}

export function validateManifest(manifest) {
  if (
    manifest.version !== 1 ||
    !/^[a-z0-9-]+$/.test(manifest.corpusId) ||
    !manifest.reference ||
    !Array.isArray(manifest.models) ||
    !manifest.models.length
  ) {
    throw new Error('Invalid corpus manifest metadata');
  }
  const names = new Set();
  for (const entry of manifest.models) {
    if (!Array.isArray(entry) || entry.length !== 2) throw new Error('Invalid corpus entry');
    const [model, hash] = entry;
    if (
      typeof model !== 'string' ||
      !model.startsWith('src/assets/') ||
      !model.endsWith('.glb') ||
      model.includes('\\') ||
      model.split('/').some(part => !part || part === '.' || part === '..') ||
      !/^[a-f0-9]{64}$/.test(hash)
    )
      throw new Error(`Invalid corpus path/hash: ${model}`);
    if (names.has(model.toLowerCase())) throw new Error(`Duplicate corpus path: ${model}`);
    names.add(model.toLowerCase());
  }
  return manifest;
}

export function runIdFromArgs(args = process.argv.slice(2)) {
  const index = args.indexOf('--run-id');
  const runId = index < 0 ? null : args[index + 1];
  if (runId !== null && !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(runId ?? '')) {
    throw new Error('Invalid --run-id; use 1–64 letters, digits, underscores or hyphens');
  }
  return runId;
}

export async function createContext(root, configurationSha256, runId) {
  if (runId !== null && !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(runId ?? '')) {
    throw new Error('Invalid run ID');
  }
  const manifest = validateManifest(
    await readJson(path.join(root, 'scripts/3d/corpus-manifest.json')),
  );
  const context = {
    corpusId: manifest.corpusId,
    corpusSha256: hashJson(manifest),
    configurationSha256,
    configFileSha256: digest(
      (await readFile(path.join(root, 'scripts/3d/gltf-transform.config.mjs'), 'utf8')).replaceAll(
        '\r\n',
        '\n',
      ),
    ),
    runId,
  };
  const runRoot = path.join(root, 'scripts/3d/generated', manifest.corpusId, runId ?? 'DRY-RUN');
  await noSymlinks(root, runRoot);
  return { root, manifest, context, runRoot, outputRoot: path.join(runRoot, 'outputs') };
}

export function requireRun(scope) {
  if (!scope.context.runId)
    throw new Error('An explicit --run-id is required; historical evidence is read-only');
}

export function assertContext(record, scope) {
  for (const [key, value] of Object.entries(scope.context)) {
    if (record?.[key] !== value) throw new Error(`Corpus/configuration/run mismatch: ${key}`);
  }
}

export async function initializeRun(scope) {
  requireRun(scope);
  await noSymlinks(scope.root, scope.runRoot);
  await mkdir(path.dirname(scope.runRoot), { recursive: true });
  // Exclusive creation prevents overwriting or resuming another/partial execution.
  await mkdir(scope.runRoot);
  await writeFile(path.join(scope.runRoot, 'context.json'), JSON.stringify(scope.context) + '\n', {
    flag: 'wx',
  });
}

export async function assertRun(scope) {
  requireRun(scope);
  await noSymlinks(scope.root, scope.runRoot);
  assertContext(await readJson(path.join(scope.runRoot, 'context.json')), scope);
}

export async function discover(root) {
  const result = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const file = path.join(root, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Symbolic link in corpus: ${file}`);
    if (entry.isDirectory()) result.push(...(await discover(file)));
    else if (entry.isFile() && /\.glb$/i.test(entry.name)) result.push(file);
  }
  return result.sort();
}

export async function verifyCorpus(
  scope,
  { assetRoot = path.join(scope.root, 'src/assets'), hashes } = {},
) {
  await noSymlinks(scope.root, assetRoot);
  const expected = new Map(
    scope.manifest.models.map(([model, hash]) => [
      model.slice('src/assets/'.length),
      hashes?.get(model) ?? hash,
    ]),
  );
  const files = await discover(assetRoot);
  const actual = new Map(files.map(file => [relative(assetRoot, file), file]));
  const missing = [...expected.keys()].filter(file => !actual.has(file));
  const additional = [...actual.keys()].filter(file => !expected.has(file));
  if (missing.length || additional.length)
    throw new Error(`Corpus paths mismatch: ${JSON.stringify({ missing, additional })}`);
  let bytes = 0;
  for (const [model, hash] of expected) {
    const buffer = await readFile(actual.get(model));
    if (digest(buffer) !== hash) throw new Error(`Corpus hash mismatch: src/assets/${model}`);
    bytes += buffer.length;
  }
  return { count: files.length, bytes };
}

export function expectedOutput(scope, model) {
  const local = model.slice('src/assets/'.length).replace(/\.glb$/, '.quantized.glb');
  return inside(scope.outputRoot, local);
}

export function validateModelSet(record, scope, hashKey) {
  assertContext(record.context, scope);
  const expected = new Map(scope.manifest.models);
  if (record.models?.length !== expected.size) throw new Error('Report corpus count mismatch');
  const seen = new Set();
  for (const model of record.models) {
    if (seen.has(model.model)) throw new Error(`Duplicate report path: ${model.model}`);
    seen.add(model.model);
    if (!expected.has(model.model) || model[hashKey] !== expected.get(model.model)) {
      throw new Error(`Report original hash/path mismatch: ${model.model}`);
    }
  }
}

export async function loadRunReport(scope) {
  await assertRun(scope);
  const analysis = await readJson(path.join(scope.runRoot, 'corpus-analysis.json'));
  validateModelSet(analysis, scope, 'sha256');
  const report = await readJson(path.join(scope.runRoot, 'run-report.json'));
  validateModelSet(report, scope, 'originalSha256');
  if (
    report.configurationSha256 !== scope.context.configurationSha256 ||
    analysis.configurationSha256 !== scope.context.configurationSha256
  ) {
    throw new Error('Report/analysis configuration mismatch');
  }
  if (report.analysisSha256 !== hashJson(analysis))
    throw new Error('Report analysis hash mismatch');
  const actions = new Map(analysis.models.map(model => [model.model, model.action]));
  for (const model of report.models) {
    if (model.action !== actions.get(model.model))
      throw new Error(`Report classification mismatch: ${model.model}`);
    if (model.action !== 'quantize') {
      if (model.output || model.outputSha256)
        throw new Error(`Unexpected skipped output: ${model.model}`);
      continue;
    }
    const output = expectedOutput(scope, model.model);
    if (
      model.output !== relative(scope.root, output) ||
      !/^[a-f0-9]{64}$/.test(model.outputSha256) ||
      !['generated', 'reused'].includes(model.status) ||
      model.validator?.errors !== 0 ||
      !model.loader?.original?.loaded ||
      !model.loader?.output?.loaded ||
      !model.structuralChecks?.boundsCenterPreserved ||
      !model.structuralChecks?.boundsSizePreserved ||
      !model.structuralChecks?.effectiveScalePreserved ||
      Object.values(model.structuralChecks ?? {}).some(value => value === false)
    ) {
      throw new Error(`Invalid or unsuccessful output report: ${model.model}`);
    }
    await noSymlinks(scope.root, output);
    if ((await hashFile(output)) !== model.outputSha256) {
      throw new Error(`Output hash mismatch: ${model.output}`);
    }
  }
  return report;
}

export function appliedHashes(report) {
  return new Map(
    report.models.map(model => [
      model.model,
      model.action === 'quantize' ? model.outputSha256 : model.originalSha256,
    ]),
  );
}

export async function writeStateAtomic(file, value) {
  const temp = file + '.tmp';
  await writeFile(temp, JSON.stringify(value) + '\n');
  await rename(temp, file);
}

// Safety ceiling for temporary JSON, not a license to commit large evidence.
// Existing report schemas stay unchanged; excess data fails instead of truncating.
export async function assertRunArtifact(scope, file, contents) {
  requireRun(scope);
  inside(scope.runRoot, relative(scope.runRoot, file));
  await noSymlinks(scope.root, file);
  if (file.endsWith('.json') && Buffer.byteLength(contents) > 1024 * 1024) {
    throw new Error(`Refusing JSON report over 1 MiB: ${relative(scope.root, file)}`);
  }
}

export async function verifyServedCorpus(scope, hashes, targetUrl) {
  return verifyServedFiles(
    scope.manifest.models.map(([model, hash]) => [
      '/' + model.replace(/^src\//, ''),
      hashes?.get(model) ?? hash,
    ]),
    targetUrl,
  );
}

export async function verifyServedFiles(files, targetUrl) {
  for (const [model, hash] of files) {
    try {
      const response = await fetch(new URL(model, targetUrl), {
        cache: 'no-store',
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (digest(Buffer.from(await response.arrayBuffer())) !== hash) {
        throw new Error('hash mismatch');
      }
    } catch (error) {
      throw new Error(`Served corpus verification failed for ${model}: ${error.message}`, {
        cause: error,
      });
    }
  }
}
