/**
 * Mock of the hybrid grading plan (`/challenges/:id/grading-plan`), for local development ONLY.
 * Registered by `registerPracticalRubricMock`; keeps its state in memory (resets on restart).
 *
 * - GET|PUT /api/practical-challenge/challenges/:id/grading-plan
 * - GET     .../grading-plan/versions/:version/prompts
 * - PUT     .../grading-plan/versions/:version/items/:item/prompt/approval
 *
 * It mirrors the contract of the backend: a PUT with a stale `expected_candidate_version_id` is a
 * 409 `CONFLICT`; a weight, minimum or threshold out of range is a 400 `VALIDATION_ERROR` with the
 * path of each field; weights that do not total 100 (or any other semantic problem) are a generic
 * 400 `PRACTICAL_EVALUATION_RUBRIC_INVALID`. A version activates in the same save unless an AI item
 * has an unapproved prompt; approving the last one activates it.
 */
import { createHash, randomUUID } from 'node:crypto';

const DIMENSION_LABELS = {
  CORRECTNESS: 'Corrección',
  COMPLEXITY: 'Complejidad',
  STYLE: 'Estilo',
};

const inRange = (value, min, max) => typeof value === 'number' && value >= min && value <= max;
const twoDecimals = value => Math.round(value * 100) / 100 === value;
const rangeError = field => ({
  field,
  code: 'VALIDATION_OUT_OF_RANGE',
  params: { min: 0, max: 100 },
});

export function registerGradingPlanMock(
  app,
  { BASE, requireSession, problem, criteria, styleChecks },
) {
  /** challengeId -> { versions, candidateId, activeId, prompts: Map<versionId:itemId, prompt> } */
  const plans = new Map();
  const planOf = id => {
    if (!plans.has(id)) {
      plans.set(id, { versions: new Map(), candidateId: null, activeId: null, prompts: new Map() });
    }
    return plans.get(id);
  };
  const aiItems = version =>
    version.document.items.filter(item => item.source === 'NON_DETERMINISTIC');
  const pendingOf = (plan, version) =>
    aiItems(version)
      .map(item => item.item_id)
      .filter(
        itemId =>
          plan.prompts.get(`${version.plan_version_id}:${itemId}`)?.approval_status !== 'APPROVED',
      );
  const stateOf = plan => {
    const candidate = plan.versions.get(plan.candidateId) ?? null;
    return {
      candidate,
      active: plan.versions.get(plan.activeId) ?? null,
      pending_prompt_item_ids:
        candidate && plan.activeId !== plan.candidateId ? pendingOf(plan, candidate) : [],
    };
  };
  const send = (res, body) => res.set('Cache-Control', 'no-store').json(body);

  /** Fills what the server owns for system items: label, description and default parameters. */
  /** What the server stores for a catalog criterion: the defaults plus what the teacher set. */
  const catalogParams = (criterion, given) => ({
    ...Object.fromEntries(
      criterion.params
        .filter(param => param.default !== undefined)
        .map(param => [param.id, param.default]),
    ),
    ...given,
  });

  /** Fills what the server owns for system items: label, description and default parameters. */
  const filled = item => {
    if (item.source !== 'DETERMINISTIC') return item;
    const catalog = item.ref_type === 'CATALOG_CRITERION' ? criteria.get(item.ref_id) : undefined;
    const isStyle = item.ref_type === 'DIMENSION' && item.ref_id === 'STYLE';
    const given = item.configuration?.params ?? {};
    let params = given;
    if (isStyle) params = { style_checks: given.style_checks ?? styleChecks.slice(0, 3) };
    if (catalog) params = catalogParams(catalog, given);
    return {
      ...item,
      configuration: {
        label: catalog?.name ?? DIMENSION_LABELS[item.ref_id] ?? item.ref_id,
        description: catalog?.description ?? '',
        params,
      },
    };
  };

  /** Annotation errors: one per field, like the bean validation of the backend. */
  const fieldErrors = document => {
    const errors = [];
    (document.items ?? []).forEach((item, index) => {
      const path = `document.items[${index}]`;
      if (!inRange(item.weight, 0, 100) || item.weight <= 0) {
        errors.push(rangeError(`${path}.weight`));
      } else if (!twoDecimals(item.weight)) {
        errors.push({ field: `${path}.weight`, code: 'VALIDATION_INVALID_VALUE', params: {} });
      }
      if (item.minimum !== null && item.minimum !== undefined && !inRange(item.minimum, 0, 100)) {
        errors.push(rangeError(`${path}.minimum`));
      }
      if (item.source === 'NON_DETERMINISTIC') {
        for (const key of ['label', 'description']) {
          if (!String(item.configuration?.[key] ?? '').trim()) {
            errors.push({
              field: `${path}.configuration.${key}`,
              code: 'VALIDATION_REQUIRED',
              params: {},
            });
          }
        }
      }
    });
    if (!inRange(document.passing_threshold, 0, 100)) {
      errors.push(rangeError('document.passingThreshold'));
    }
    return errors;
  };

  /** The params a system item may carry: Style only style_checks, a catalog criterion its own. */
  const paramsInvalid = (item, language) => {
    const params = item.configuration?.params ?? {};
    const keys = Object.keys(params);
    if (item.ref_type === 'DIMENSION') {
      if (!DIMENSION_LABELS[item.ref_id]) return true;
      if (item.ref_id !== 'STYLE') return keys.length > 0;
      if (keys.some(key => key !== 'style_checks')) return true;
      const checks = params.style_checks;
      return (
        checks !== undefined &&
        (!Array.isArray(checks) ||
          checks.length === 0 ||
          checks.some(check => !styleChecks.includes(check)))
      );
    }
    const criterion = criteria.get(item.ref_id);
    if (!criterion) return true;
    const support = criterion.support?.find(entry => entry.language === language);
    if (support?.applicability === 'NOT_APPLICABLE') return true;
    if (keys.some(key => !criterion.params.some(param => param.id === key))) return true;
    return criterion.params.some(param => {
      const value = params[param.id];
      return typeof value === 'number' && (value < param.min || value > param.max);
    });
  };

  const semanticallyInvalid = document => {
    const items = document.items ?? [];
    const total = Math.round(items.reduce((sum, item) => sum + Number(item.weight), 0) * 100) / 100;
    const ids = items.map(item => item.item_id);
    const refs = items.map(item => `${item.source}:${item.ref_type}:${item.ref_id}`);
    return (
      items.length === 0 ||
      total !== 100 ||
      new Set(ids).size !== ids.length ||
      new Set(refs).size !== refs.length ||
      items.some(item => item.source === 'DETERMINISTIC' && paramsInvalid(item, document.language))
    );
  };

  const promptOf = (plan, version, item) => {
    const key = `${version.plan_version_id}:${item.item_id}`;
    if (!plan.prompts.has(key)) {
      const preview = {
        system_instructions: `Grade the code of the student against the criterion "${item.configuration.label}". Use only evidence found in the code.`,
        input_json: {
          criterion: {
            id: item.item_id,
            label: item.configuration.label,
            description: item.configuration.description,
          },
          submission_files: ['<student files>'],
        },
        output_schema_json: {
          type: 'object',
          required: ['score', 'evidence'],
          properties: { score: { type: 'number' }, evidence: { type: 'string' } },
        },
      };
      plan.prompts.set(key, {
        rubric_version_id: randomUUID(),
        prompt_template_version: 'practical-grading-v2',
        preview_sha256: createHash('sha256').update(JSON.stringify(preview)).digest('hex'),
        ...preview,
        approval_status: 'PENDING',
        approved_by: null,
        approved_at: null,
      });
    }
    return plan.prompts.get(key);
  };

  app.get(`${BASE}/challenges/:id/grading-plan`, (req, res) => {
    if (requireSession(req, res)) send(res, stateOf(planOf(req.params.id)));
  });

  app.put(`${BASE}/challenges/:id/grading-plan`, (req, res) => {
    if (!requireSession(req, res)) return;
    const plan = planOf(req.params.id);
    if ((req.body?.expected_candidate_version_id ?? null) !== plan.candidateId) {
      problem(res, 409, 'conflict', 'The candidate changed.', undefined, 'CONFLICT');
      return;
    }
    const document = req.body?.document ?? {};
    const errors = fieldErrors(document);
    if (errors.length > 0) {
      problem(res, 400, 'validation-error', 'Validation failed.', errors, 'VALIDATION_ERROR');
      return;
    }
    if (semanticallyInvalid(document)) {
      problem(
        res,
        400,
        'practical-evaluation-rubric-invalid',
        'The grading plan has invalid weights, references, parameters or language support',
        undefined,
        'PRACTICAL_EVALUATION_RUBRIC_INVALID',
      );
      return;
    }
    const normalized = { ...document, items: document.items.map(filled) };
    // Like the backend's hash check: the same content reuses the candidate instead of a new version.
    const current = plan.versions.get(plan.candidateId);
    if (current && JSON.stringify(current.document) === JSON.stringify(normalized)) {
      send(res, stateOf(plan));
      return;
    }
    const version = {
      plan_version_id: randomUUID(),
      version: plan.versions.size + 1,
      created_at: new Date().toISOString(),
      document: normalized,
    };
    plan.versions.set(version.plan_version_id, version);
    plan.candidateId = version.plan_version_id;
    if (aiItems(version).length === 0) plan.activeId = version.plan_version_id;
    send(res, stateOf(plan));
  });

  app.get(`${BASE}/challenges/:id/grading-plan/versions/:version/prompts`, (req, res) => {
    if (!requireSession(req, res)) return;
    const plan = planOf(req.params.id);
    const version = plan.versions.get(req.params.version);
    if (!version) {
      problem(res, 404, 'not-found', 'Unknown version.', undefined, 'NOT_FOUND');
      return;
    }
    send(
      res,
      aiItems(version).map(item => ({
        plan_version_id: version.plan_version_id,
        item_id: item.item_id,
        prompt: promptOf(plan, version, item),
      })),
    );
  });

  app.put(
    `${BASE}/challenges/:id/grading-plan/versions/:version/items/:item/prompt/approval`,
    (req, res) => {
      if (!requireSession(req, res)) return;
      const plan = planOf(req.params.id);
      const version = plan.versions.get(req.params.version);
      const item = version && aiItems(version).find(entry => entry.item_id === req.params.item);
      if (!item) {
        problem(res, 404, 'not-found', 'Unknown item.', undefined, 'NOT_FOUND');
        return;
      }
      const prompt = promptOf(plan, version, item);
      if (
        req.body?.rubric_version_id !== prompt.rubric_version_id ||
        req.body?.preview_sha256 !== prompt.preview_sha256
      ) {
        problem(
          res,
          400,
          'validation-error',
          'The prompt changed.',
          [{ field: 'preview_sha256', code: 'VALIDATION_INVALID_VALUE', params: {} }],
          'VALIDATION_ERROR',
        );
        return;
      }
      if (prompt.approval_status !== 'APPROVED') {
        Object.assign(prompt, {
          approval_status: 'APPROVED',
          approved_by: 'profesor@utn.edu.ar',
          approved_at: new Date().toISOString(),
        });
      }
      if (version.plan_version_id === plan.candidateId && pendingOf(plan, version).length === 0) {
        plan.activeId = version.plan_version_id;
      }
      send(res, { plan_version_id: version.plan_version_id, item_id: item.item_id, prompt });
    },
  );
}
