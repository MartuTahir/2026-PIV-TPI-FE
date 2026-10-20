/**
 * Auto-grading and authoring mock for "Ejecución y límites" (HU-8.3-T9 / #847).
 * Local development ONLY.
 *
 * Endpoints:
 * - GET  /api/sandbox/grading/profiles
 * - POST /api/sandbox/grading/config/validate
 * - GET  /api/practical-challenge/challenges/:id
 * - GET  /api/practical-challenge/challenges/:id/content/status
 * - GET  /api/practical-challenge/challenges/:id/template/files
 * - POST /api/practical-challenge/challenges/:id/template/sync
 *
 * Challenge variants by ID:
 * - default / authoring-ok: valid 100 points configuration
 * - authoring-sum-90: returns grading.yml summing to 90 points (POINTS_SUM 422)
 * - authoring-overlap: returns grading.yml with classes overlap across suites 0 and 1 (OVERLAP 422)
 * - authoring-403: returns 403 Forbidden
 * - authoring-500: returns 500 Internal Server Error
 * - authoring-slow: delays answer by 3000 ms
 */

export const AUTO_GRADING_SLOW_DELAY_MS = 3000;
const DEFAULT_DELAY_MS = 200;

export const VALID_GRADING_YAML = `schemaVersion: 1
profile: java21-junit
limits:
  timeoutSec: 20
  memoryMb: 512
suites:
  - id: base-tests
    name: "Casos Base y Conectividad Directa"
    points: 30
    scoring: proportional
    select:
      classes:
        - ar.edu.utn.dijkstra.BasicDijkstraTest
      methods:
        - testCaminoDirectoDosNodos
        - testGrafoLineaSimple

  - id: complex-graphs
    name: "Grafos Complejos y Ciclos"
    points: 40
    scoring: all_or_nothing
    visibility: score
    select:
      classes:
        - ar.edu.utn.dijkstra.ComplexGraphTest
      methods:
        - testGrafoConCiclosPonderados
        - testGrafoDesconexoInfinito

  - id: stress-suite
    name: "Batería de Pruebas de Estrés y Rendimiento"
    points: 30
    scoring: proportional
    select:
      classes:
        - ar.edu.utn.dijkstra.StressPerformanceTest
`;

export const SUM_90_GRADING_YAML = `schemaVersion: 1
profile: java21-junit
limits:
  timeoutSec: 20
  memoryMb: 512
suites:
  - id: base-tests
    name: "Casos Base"
    points: 50
    scoring: proportional
    select:
      classes:
        - ar.edu.utn.dijkstra.BasicDijkstraTest
  - id: complex-graphs
    name: "Grafos Complejos"
    points: 40
    scoring: all_or_nothing
    select:
      classes:
        - ar.edu.utn.dijkstra.ComplexGraphTest
`;

export const OVERLAP_GRADING_YAML = `schemaVersion: 1
profile: java21-junit
limits:
  timeoutSec: 20
  memoryMb: 512
suites:
  - id: base-tests
    name: "Casos Base"
    points: 50
    scoring: proportional
    select:
      classes:
        - ar.edu.utn.dijkstra.BasicDijkstraTest
  - id: duplicate-suite
    name: "Prueba con Solapamiento"
    points: 50
    scoring: proportional
    select:
      classes:
        - ar.edu.utn.dijkstra.BasicDijkstraTest
`;

/** Builds the grading profiles wire representation matching GradingProfilesWire. */
export function buildGradingProfilesWire() {
  return {
    profiles: [
      {
        id: 'java21-junit',
        display_name: 'Java 21 · JUnit 5',
        image: 'ghcr.io/2026-p4-fe/sandbox-java21:latest',
        desktop_toolchain_image: null,
        card_types: [
          {
            id: 'class',
            label: 'Clase completa',
            selectors: [
              {
                field: 'classes',
                label: 'Clase',
                format: 'java-binary-name',
                min: 1,
                max: 1,
              },
            ],
          },
          {
            id: 'methods',
            label: 'Métodos puntuales',
            selectors: [
              {
                field: 'classes',
                label: 'Clase',
                format: 'java-binary-name',
                min: 1,
                max: 1,
              },
              {
                field: 'methods',
                label: 'Métodos',
                format: 'java-method-name',
                min: 1,
                max: 50,
              },
            ],
          },
        ],
        limits: {
          default_timeout_sec: 20,
          max_timeout_sec: 120,
          timeout_options_sec: [5, 10, 15, 20, 30, 60, 120],
          default_memory_mb: 512,
          max_memory_mb: 1024,
          memory_options_mb: [256, 512, 1024],
        },
      },
    ],
  };
}

/** In-memory state of template files per challenge ID. */
const challengeFilesStore = new Map();

function defaultFilesFor(id) {
  let yaml = VALID_GRADING_YAML;
  if (id === 'authoring-sum-90') yaml = SUM_90_GRADING_YAML;
  else if (id === 'authoring-overlap') yaml = OVERLAP_GRADING_YAML;

  return [
    {
      path: 'consigna.md',
      content: '# Consigna del desafío\n\nImplementá los algoritmos requeridos.',
    },
    {
      path: 'tests/grading.yml',
      content: yaml,
    },
    {
      path: 'tests/src/test/java/ar/edu/utn/dijkstra/BasicDijkstraTest.java',
      content: `package ar.edu.utn.dijkstra;

import org.junit.jupiter.api.Test;

public class BasicDijkstraTest {
    @Test
    void testCaminoDirectoDosNodos() {}

    @Test
    void testGrafoLineaSimple() {}
}
`,
    },
    {
      path: 'tests/src/test/java/ar/edu/utn/dijkstra/ComplexGraphTest.java',
      content: `package ar.edu.utn.dijkstra;

import org.junit.jupiter.api.Test;

public class ComplexGraphTest {
    @Test
    void testGrafoConCiclosPonderados() {}

    @Test
    void testGrafoDesconexoInfinito() {}
}
`,
    },
    {
      path: 'tests/src/test/java/ar/edu/utn/dijkstra/StressPerformanceTest.java',
      content: `package ar.edu.utn.dijkstra;

import org.junit.jupiter.api.Test;

public class StressPerformanceTest {
    @Test
    void testGrafoMilNodos() {}

    @Test
    void testMatrizAdyacenciaGigante() {}
}
`,
    },
  ];
}

/**
 * Validates grading YAML text against Sandbox rules.
 * Returns either { valid: true, warnings: [] } or 422 problem body with errors.
 */
export function validateGradingYamlText(yamlText) {
  if (typeof yamlText !== 'string' || !yamlText.trim()) {
    return {
      status: 422,
      body: {
        type: 'https://tpi.utn.frc/errors/sandbox-invalid-grading-config',
        title: 'SANDBOX_INVALID_GRADING_CONFIG',
        status: 422,
        detail: 'The grading configuration has errors.',
        instance: '/api/sandbox/grading/config/validate',
        code: 'SANDBOX_INVALID_GRADING_CONFIG',
        params: { errorCount: 1 },
        errors: [{ field: 'grading_config', code: 'YAML_SYNTAX', params: { rule: 'YAML_SYNTAX' } }],
      },
    };
  }

  // Parse suite blocks and point values
  const pointsMatches = [...yamlText.matchAll(/points:\s*(\d+)/g)];
  const totalPoints = pointsMatches.reduce((acc, m) => acc + parseInt(m[1], 10), 0);

  const errors = [];

  // Check for class overlap between suites
  const suiteMatches = yamlText.split(/- id:\s*/);
  const suiteClasses = [];
  if (suiteMatches.length > 1) {
    for (let i = 1; i < suiteMatches.length; i++) {
      const suiteText = suiteMatches[i];
      const classMatches = [...suiteText.matchAll(/-\s+([a-zA-Z0-9_$.]+)/g)].map(m => m[1]);
      suiteClasses.push(classMatches);
    }

    // Check if suite 1 has classes from suite 0
    if (suiteClasses.length > 1) {
      for (let s = 1; s < suiteClasses.length; s++) {
        for (const cls of suiteClasses[s]) {
          for (let prev = 0; prev < s; prev++) {
            if (suiteClasses[prev].includes(cls)) {
              errors.push({
                field: `suites[${s}].select.classes`,
                code: 'VALIDATION_INVALID_VALUE',
                params: {
                  rule: 'OVERLAP',
                  otherSuiteIndex: prev,
                },
              });
              break;
            }
          }
        }
      }
    }
  }

  // Check points sum rule
  if (totalPoints !== 100) {
    errors.push({
      field: 'suites',
      code: 'VALIDATION_INVALID_VALUE',
      params: {
        rule: 'POINTS_SUM',
        expected: 100,
        actual: totalPoints,
      },
    });
  }

  if (errors.length > 0) {
    return {
      status: 422,
      body: {
        type: 'https://tpi.utn.frc/errors/sandbox-invalid-grading-config',
        title: 'SANDBOX_INVALID_GRADING_CONFIG',
        status: 422,
        detail: 'The grading configuration has errors.',
        instance: '/api/sandbox/grading/config/validate',
        code: 'SANDBOX_INVALID_GRADING_CONFIG',
        params: { errorCount: errors.length },
        errors,
      },
    };
  }

  return {
    status: 200,
    body: {
      valid: true,
      warnings: [],
    },
  };
}

/**
 * Registers auto-grading and practical-challenge authoring routes on the mock server.
 *
 * @param {import('express').Express} app Express application.
 * @param {{ requireSession: Function }} helpers Helpers for authentication.
 */
export function registerAutoGradingMock(app, optionsOrFn) {
  const requireSession =
    typeof optionsOrFn === 'function' ? optionsOrFn : optionsOrFn?.requireSession;
  const send = (res, status, body, delayMs = DEFAULT_DELAY_MS, type = 'application/json') => {
    setTimeout(() => {
      res.status(status).type(type).send(JSON.stringify(body));
    }, delayMs);
  };

  const sendProblem = (req, res, status, error, detail) =>
    send(
      res,
      status,
      {
        type: `https://tpi.utn.frc/errors/${error.toLowerCase().replace(/_/g, '-')}`,
        title: error,
        status,
        detail: detail || `Mock error: ${error}`,
        instance: req.originalUrl,
        code: error,
        params: {},
        errors: [],
        timestamp: new Date().toISOString(),
      },
      DEFAULT_DELAY_MS,
      'application/problem+json',
    );

  // 1. GET /api/sandbox/grading/profiles
  app.get('/api/sandbox/grading/profiles', (req, res) => {
    if (!requireSession(req, res)) return;
    send(res, 200, buildGradingProfilesWire());
  });

  // 2. POST /api/sandbox/grading/config/validate
  app.post('/api/sandbox/grading/config/validate', (req, res) => {
    if (!requireSession(req, res)) return;

    const variant = req.headers['x-mock-variant'];
    if (variant === '403') {
      return sendProblem(req, res, 403, 'FORBIDDEN', 'No tenés permiso para validar la corrección');
    }
    if (variant === '500') {
      return sendProblem(req, res, 500, 'INTERNAL_SERVER_ERROR', 'No se pudo validar; reintentá');
    }

    const delay = variant === 'slow' ? AUTO_GRADING_SLOW_DELAY_MS : DEFAULT_DELAY_MS;
    const gradingConfig = req.body?.grading_config ?? req.body?.gradingConfig;

    const result = validateGradingYamlText(gradingConfig);
    const contentType = result.status === 422 ? 'application/problem+json' : 'application/json';
    send(res, result.status, result.body, delay, contentType);
  });

  // 3. GET /api/practical-challenge/challenges/:id
  app.get('/api/practical-challenge/challenges/:id', (req, res) => {
    if (!requireSession(req, res)) return;
    const { id } = req.params;

    if (id === 'authoring-403') {
      return sendProblem(req, res, 403, 'FORBIDDEN', 'No tenés permiso');
    }
    if (id === 'authoring-500') {
      return sendProblem(req, res, 500, 'INTERNAL_SERVER_ERROR', 'Error interno');
    }

    const delay = id === 'authoring-slow' ? AUTO_GRADING_SLOW_DELAY_MS : DEFAULT_DELAY_MS;
    send(
      res,
      200,
      {
        id,
        language: 'JAVA',
        difficulty: 'BASIC',
        type: 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
        title: `Desafío de prueba (${id})`,
        statement: '# Consigna del desafío\n\nImplementá los algoritmos requeridos.',
      },
      delay,
    );
  });

  // 4. GET /api/practical-challenge/challenges/:id/content/status
  app.get('/api/practical-challenge/challenges/:id/content/status', (req, res) => {
    if (!requireSession(req, res)) return;
    const { id } = req.params;

    if (id === 'authoring-403') {
      return sendProblem(req, res, 403, 'FORBIDDEN', 'No tenés permiso');
    }
    if (id === 'authoring-500') {
      return sendProblem(req, res, 500, 'INTERNAL_SERVER_ERROR', 'Error interno');
    }

    const delay = id === 'authoring-slow' ? AUTO_GRADING_SLOW_DELAY_MS : DEFAULT_DELAY_MS;
    send(res, 200, { complete: true, missing: [] }, delay);
  });

  // 5. GET /api/practical-challenge/challenges/:id/template/files
  app.get('/api/practical-challenge/challenges/:id/template/files', (req, res) => {
    if (!requireSession(req, res)) return;
    const { id } = req.params;

    if (id === 'authoring-403') {
      return sendProblem(req, res, 403, 'FORBIDDEN', 'No tenés permiso para ver los archivos');
    }
    if (id === 'authoring-500') {
      return sendProblem(
        req,
        res,
        500,
        'INTERNAL_SERVER_ERROR',
        'Error interno al cargar archivos',
      );
    }

    const delay = id === 'authoring-slow' ? AUTO_GRADING_SLOW_DELAY_MS : DEFAULT_DELAY_MS;
    const files = challengeFilesStore.get(id) || defaultFilesFor(id);
    send(res, 200, files, delay);
  });

  // 6. POST /api/practical-challenge/challenges/:id/template/sync
  app.post('/api/practical-challenge/challenges/:id/template/sync', (req, res) => {
    if (!requireSession(req, res)) return;
    const { id } = req.params;

    if (id === 'authoring-403') {
      return sendProblem(req, res, 403, 'FORBIDDEN', 'No tenés permiso para guardar');
    }
    if (id === 'authoring-500') {
      return sendProblem(req, res, 500, 'INTERNAL_SERVER_ERROR', 'Error interno al sincronizar');
    }

    const incomingFiles = req.body?.files ?? [];
    const deletedPaths = new Set(req.body?.deletedPaths ?? []);

    const currentFiles = (challengeFilesStore.get(id) || defaultFilesFor(id)).filter(
      file => !deletedPaths.has(file.path),
    );

    const updatedMap = new Map(currentFiles.map(f => [f.path, f]));
    for (const f of incomingFiles) {
      updatedMap.set(f.path, f);
    }

    challengeFilesStore.set(id, Array.from(updatedMap.values()));

    const delay = id === 'authoring-slow' ? AUTO_GRADING_SLOW_DELAY_MS : DEFAULT_DELAY_MS;
    send(
      res,
      200,
      {
        commitSha: 'mock7995d0669commit',
        branch: 'main',
        timestamp: new Date().toISOString(),
      },
      delay,
    );
  });

  console.log(
    '[auto-grading mock] /api/sandbox and /api/practical-challenge authoring endpoints registered',
  );
}
