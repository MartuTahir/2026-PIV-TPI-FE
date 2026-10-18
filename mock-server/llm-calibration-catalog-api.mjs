/**
 * Mock of the calibration catalogs of llm-service, registered by `llm-calibration-api.mjs` so it
 * shares its course state and helpers: the evaluator skills of a course and the context estimate.
 * Snake_case like the real service.
 *
 * Scenario `estimate-fail` (`LLM_CALIBRATION_MOCK_SCENARIO`): the estimate answers 503, as the
 * real skill handler does when a dependency fails.
 */

const SKILLS = [
  {
    skill_key: 'rigor-pedagogico',
    name: 'Rigor pedagógico',
    description: 'Penaliza cuando el tutor da la solución en lugar de guiar.',
    tool_type: 'PROMPT',
    system_instruction:
      'Revisá si el tutor entregó código completo o la respuesta final. Si lo hizo, bajá la autonomía.',
  },
  {
    skill_key: 'claridad-tecnica',
    name: 'Claridad técnica',
    description: 'Mira si el estudiante explica su razonamiento con términos correctos.',
    tool_type: 'PROMPT',
    system_instruction:
      'Valorá que el estudiante nombre estructuras y conceptos con precisión. No premies la jerga vacía.',
  },
  {
    skill_key: 'buenas-practicas',
    name: 'Buenas prácticas',
    description: 'Tiene en cuenta nombres, pruebas y casos borde en lo que propone el estudiante.',
    tool_type: 'PROMPT',
    system_instruction:
      'Considerá si el estudiante prueba casos borde y elige nombres claros. Es un criterio menor.',
  },
];
const LIMIT_TOKENS = 8192;

/** About four characters per token, like llm-service when it has no exact tokenizer. */
const approximateTokens = text =>
  !text || !String(text).trim() ? 0 : Math.floor(([...String(text)].length + 3) / 4);

export function registerLlmCalibrationCatalogMock(app, { route, send, problem, scenario }) {
  const skillsOf = state => {
    state.activeSkills ??= new Set(['rigor-pedagogico']);
    return state.activeSkills;
  };
  const skillView = (skill, active) => ({
    skill_key: skill.skill_key,
    name: skill.name,
    description: skill.description,
    tool_type: skill.tool_type,
    is_active: active,
    version: 1,
    visibility: 'PUBLIC',
    state: 'AVAILABLE',
    tags: [],
    is_favorite: false,
  });
  const courseSkills = state => {
    const active = skillsOf(state);
    return SKILLS.map(skill => skillView(skill, active.has(skill.skill_key)));
  };

  app.get(
    '/api/llm/courses/:courseId/evaluator-skills',
    route((req, res, state) => send(res, 200, courseSkills(state))),
  );
  app.put(
    '/api/llm/courses/:courseId/evaluator-skills',
    route((req, res, state) => {
      const keys = req.body?.active_skill_keys ?? [];
      if (!Array.isArray(keys) || keys.some(key => !SKILLS.some(s => s.skill_key === key)))
        return problem(
          res,
          422,
          'UNKNOWN_SKILL_KEY',
          'Una o más skills especificadas no existen en el catálogo',
        );
      state.activeSkills = new Set(keys);
      return send(res, 200, courseSkills(state));
    }),
  );
  app.get(
    '/api/llm/evaluator-skills/:skillKey/content',
    route((req, res) => {
      const skill = SKILLS.find(item => item.skill_key === req.params.skillKey);
      return skill
        ? send(res, 200, {
            skill_key: skill.skill_key,
            name: skill.name,
            system_instruction: skill.system_instruction,
            version: 1,
            content_hash: `hash-${skill.skill_key}`,
          })
        : problem(res, 404, 'not_found', 'Skill no encontrada');
    }),
  );
  app.post(
    '/api/llm/evaluator-skill-context/estimate',
    route((req, res) => {
      if (scenario === 'estimate-fail')
        return problem(res, 503, 'SKILL_DEPENDENCY_FAILURE', 'SKILL_DEPENDENCY_FAILURE');
      const model = req.query.model;
      const components = req.body ?? {};
      if (!model || typeof components !== 'object' || Array.isArray(components))
        return problem(res, 400, 'SKILL_REQUEST_INVALID', 'SKILL_REQUEST_INVALID');
      const counts = Object.fromEntries(
        Object.entries(components).map(([key, text]) => [key, approximateTokens(text)]),
      );
      const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
      return send(res, 200, {
        model,
        estimated_tokens: total,
        limit_tokens: LIMIT_TOKENS,
        components: counts,
        exact_tokenizer: /gpt-4|gpt-3\.5|gpt-oss/.test(model),
        within_limit: total <= LIMIT_TOKENS,
      });
    }),
  );
}
