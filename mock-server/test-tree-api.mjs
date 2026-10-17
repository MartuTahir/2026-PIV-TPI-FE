/**
 * Test tree mock for the auto-grading "2. PRUEBAS" section (HU-8.3-T6). Local development ONLY.
 *
 * `GET /api/engine-challenge/challenges/:id/test-tree?profile=<profileId>` answers the classes and
 * test methods found in the challenge's test repository. The real owner and path are not defined
 * yet (HU-8.5-T2); the frontend requests the same path (see `testTreeEndpoint` in
 * src/app/features/challenges/practical-challenges/auto-grading/data-access/test-tree/).
 *
 * Variants by challenge id, to see every UI state:
 *   tree-ok     (default for any other id) the java21-junit tree of the spec
 *   tree-empty  `"classes": []`
 *   tree-404    404 application/problem+json (no test repository)
 *   tree-500    500 application/problem+json
 *   tree-slow   the tree-ok body after 3 s
 *
 * Wire format: snake_case body (every key is one word) and problem+json errors. The answers bypass
 * the server's camelCase middleware (it only wraps `res.json`). This module imports nothing from
 * Node so a frontend spec can import its payload builders (test-tree.contract.spec.ts).
 */

/** Route of the mock; the frontend contract spec checks it against `testTreeEndpoint`. */
export const TEST_TREE_ROUTE = '/api/engine-challenge/challenges/:id/test-tree';

/** Delay of the `tree-slow` variant. */
export const TEST_TREE_SLOW_DELAY_MS = 3000;

/** Latency of every other answer, to see the loading state. */
const DEFAULT_DELAY_MS = 300;

/** The java21-junit tree of the HU-8.3-T6 spec, verbatim. A fresh copy on every call. */
export function buildTestTreeOk() {
  return {
    profile: 'java21-junit',
    classes: [
      {
        name: 'ar.edu.utn.dijkstra.BasicDijkstraTest',
        methods: [
          'testCaminoDirectoDosNodos',
          'testGrafoLineaSimple',
          'testGrafoVacio',
          'testNodoAislado',
          'testPesoCero',
          'testPesosIguales',
        ],
      },
      {
        name: 'ar.edu.utn.dijkstra.ComplexGraphTest',
        methods: [
          'testGrafoConCiclosPonderados',
          'testGrafoDesconexoInfinito',
          'testGrafoDensoCompleto',
        ],
      },
      {
        name: 'ar.edu.utn.dijkstra.StressPerformanceTest',
        methods: ['testGrafoDeMilNodos', 'testGrafoDeDiezMilAristas'],
      },
      {
        name: 'ar.edu.utn.dijkstra.util.GraphBuilderTest$Fixtures',
        methods: ['buildsEmptyGraph'],
      },
    ],
  };
}

/** The `tree-empty` body: same profile, no classes. */
export function buildTestTreeEmpty() {
  return { profile: 'java21-junit', classes: [] };
}

/**
 * Registers the test tree route on the mock server. It needs a mock session (log in first), like
 * the gateway in front of the real service.
 *
 * @param {import('express').Express} app the mock server.
 * @param {{ requireSession: Function }} helpers session check of the mock server.
 */
export function registerTestTreeMock(app, { requireSession }) {
  const send = (res, status, body, delayMs = DEFAULT_DELAY_MS, type = 'application/json') =>
    setTimeout(() => res.status(status).type(type).send(JSON.stringify(body)), delayMs);

  const sendProblem = (req, res, status, error) =>
    send(
      res,
      status,
      {
        type: `urn:tpi:engine-challenge:problem:${error}`,
        title: error,
        status,
        detail: `Mock test tree: ${error}`,
        instance: req.originalUrl,
        error,
      },
      DEFAULT_DELAY_MS,
      'application/problem+json',
    );

  app.get(TEST_TREE_ROUTE, (req, res) => {
    if (!requireSession(req, res)) return;
    if (typeof req.query.profile !== 'string' || req.query.profile === '') {
      sendProblem(req, res, 400, 'profile_required');
      return;
    }
    switch (req.params.id) {
      case 'tree-empty':
        send(res, 200, buildTestTreeEmpty());
        return;
      case 'tree-404':
        sendProblem(req, res, 404, 'test_tree_not_found');
        return;
      case 'tree-500':
        sendProblem(req, res, 500, 'internal_error');
        return;
      case 'tree-slow':
        send(res, 200, buildTestTreeOk(), TEST_TREE_SLOW_DELAY_MS);
        return;
      default:
        send(res, 200, buildTestTreeOk());
    }
  });

  console.log(`[test-tree mock] ${TEST_TREE_ROUTE} ready (tree-empty|tree-404|tree-500|tree-slow)`);
}
