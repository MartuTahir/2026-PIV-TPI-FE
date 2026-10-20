/**
 * Mock of the Sandbox dry-run API (HU-9.2-T6), for local development ONLY.
 *
 * `POST /api/sandbox/executions/dry-run` accepts a draft `grading.yml` and answers `202`;
 * `GET /api/sandbox/executions/dry-run/:dryRunId` goes QUEUED, RUNNING, then a terminal status by
 * the number of queries, so the polling screen can be seen working. Keys are snake_case, like the
 * real service: the front's case converter maps them. State is in memory and resets on restart.
 *
 * The result depends on a marker anywhere in the `grading_config` text (the front compiles the
 * form, so type it in a test name, e.g. "Casos # mock:error"):
 * - `# mock:partial` COMPLETED, 70 of 100 points, one failing test per suite;
 * - `# mock:full` COMPLETED, 100 of 100 points, every test passes;
 * - `# mock:error` ends INTERNAL_ERROR, without score or detail;
 * - `# mock:rate-limit` the POST answers 429 with `Retry-After: 30`.
 * Without a marker the runs alternate partial, full, partial, ...
 *
 * Suites are the `id:` lines of the config, so the cards of the form show up by name. Each suite
 * has four tests.
 */
import { createHash, randomUUID } from 'node:crypto';

const BASE = '/api/sandbox/executions/dry-run';
const SHA = /^[0-9a-f]{40}$/;
const TESTS_PER_SUITE = 4;
const RATE_LIMIT_RETRY_AFTER_SECONDS = 30;
/** Queries that answer QUEUED and RUNNING before the terminal status. */
const QUEUED_QUERIES = 1;
const RUNNING_QUERIES = 1;

/** Dry-runs by id: the variant to play, the config hash and how many times it was queried. */
const runs = new Map();
let accepted = 0;

function problem(res, status, slug, detail, extra = {}) {
  return res.status(status).json({
    type: `https://tpi.utn.edu.ar/errors/${slug}`,
    title: slug,
    status,
    detail,
    instance: '',
    request_id: randomUUID(),
    ...extra,
  });
}

function violation(field, code) {
  return { field, code, params: {} };
}

/** First invalid field of the request, or null when it is valid. */
function invalidField(body) {
  const checks = [
    ['grading_config', typeof body?.grading_config === 'string' && body.grading_config !== ''],
    ['source.repo', typeof body?.source?.repo === 'string' && body.source.repo !== ''],
    ['source.sha', SHA.test(body?.source?.sha ?? '')],
    ['tests.repo', typeof body?.tests?.repo === 'string' && body.tests.repo !== ''],
    ['tests.sha', SHA.test(body?.tests?.sha ?? '')],
    ['tests.path', typeof body?.tests?.path === 'string' && body.tests.path !== ''],
  ];
  return checks.find(([, valid]) => !valid)?.[0] ?? null;
}

function variantOf(gradingConfig) {
  const marker = /#\s*mock:(partial|full|error|rate-limit)/.exec(gradingConfig)?.[1];
  if (marker) return marker;
  accepted += 1;
  return accepted % 2 === 1 ? 'partial' : 'full';
}

function suiteIds(gradingConfig) {
  const ids = [...gradingConfig.matchAll(/^\s*-?\s*id:\s*"?([^"\n]+?)"?\s*$/gm)].map(m => m[1]);
  return ids.length > 0 ? ids : ['suite-1'];
}

/** Splits `total` into `parts` integers that add up to it. */
function split(total, parts) {
  const base = Math.floor(total / parts);
  return Array.from({ length: parts }, (_, i) =>
    i === parts - 1 ? total - base * (parts - 1) : base,
  );
}

function completedBody(run) {
  const ids = suiteIds(run.gradingConfig);
  const full = run.variant === 'full';
  const maxes = split(100, ids.length);
  const earned = full ? maxes : split(70, ids.length);
  const tests = ids.flatMap(id =>
    Array.from({ length: TESTS_PER_SUITE }, (_, i) => ({
      suite: id,
      class_name: `com.acme.${id.replace(/[^A-Za-z0-9]/g, '')}Test`,
      method_name: `case${i + 1}`,
      tags: [],
      status: full || i < TESTS_PER_SUITE - 1 ? 'PASSED' : 'FAILED',
    })),
  );
  return {
    score: { earned: full ? 100 : 70, max: 100 },
    compilation: { status: 'OK' },
    suites: ids.map((id, i) => ({
      id,
      status: 'COMPLETED',
      score: { earned: earned[i], max: maxes[i] },
      passed_tests: full ? TESTS_PER_SUITE : TESTS_PER_SUITE - 1,
      total_tests: TESTS_PER_SUITE,
    })),
    tests,
  };
}

function bodyOf(id, run) {
  run.queries += 1;
  const base = { dry_run_id: id, config_sha256: run.configSha256, created_at: run.createdAt };
  if (run.queries <= QUEUED_QUERIES) return { ...base, status: 'QUEUED' };
  if (run.queries <= QUEUED_QUERIES + RUNNING_QUERIES) return { ...base, status: 'RUNNING' };
  const completedAt = new Date().toISOString();
  return run.variant === 'error'
    ? { ...base, status: 'INTERNAL_ERROR', completed_at: completedAt }
    : { ...base, status: 'COMPLETED', completed_at: completedAt, ...completedBody(run) };
}

/**
 * Registers the dry-run routes.
 * @param app express app
 * @param options.requireSession answers 401 and returns null when there is no session
 */
export function registerSandboxDryRunMock(app, { requireSession }) {
  app.post(BASE, (req, res) => {
    if (!requireSession(req, res)) return;
    const field = invalidField(req.body);
    if (field) {
      return problem(res, 400, 'validation', 'Invalid request.', {
        errors: [violation(field, 'VALIDATION_REQUIRED')],
      });
    }
    const gradingConfig = req.body.grading_config;
    const variant = variantOf(gradingConfig);
    if (variant === 'rate-limit') {
      res.set('Retry-After', String(RATE_LIMIT_RETRY_AFTER_SECONDS));
      return problem(res, 429, 'sandbox-dry-run-rate-limited', 'Hourly dry-run limit reached.', {
        retry_after_seconds: RATE_LIMIT_RETRY_AFTER_SECONDS,
      });
    }
    const id = randomUUID();
    const configSha256 = createHash('sha256').update(gradingConfig, 'utf8').digest('hex');
    runs.set(id, {
      variant,
      gradingConfig,
      configSha256,
      createdAt: new Date().toISOString(),
      queries: 0,
    });
    res.status(202).json({ dry_run_id: id, status: 'QUEUED', config_sha256: configSha256 });
  });

  app.get(`${BASE}/:dryRunId`, (req, res) => {
    if (!requireSession(req, res)) return;
    const run = runs.get(req.params.dryRunId);
    if (!run) return problem(res, 404, 'resource-not-found', 'Dry-run not found.');
    res.json(bodyOf(req.params.dryRunId, run));
  });
}
