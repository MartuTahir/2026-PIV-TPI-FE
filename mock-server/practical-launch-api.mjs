/** Local-only launch fixtures. No image is published and no desktop session is created. */

/** How long the fake Motor takes to create an attempt (the real one takes about 10 s). */
export const SLOW_START_MS = 2500;
/** How long a `demo-provisioning` repository stays PROVISIONING after it is first read. */
export const PROVISIONING_MS = 6000;

/**
 * Challenge ids that exercise the start flow, and the attempt each one opens:
 * - `demo-slow`: slow start, repository PROVISIONING for 6 s and then READY.
 * - `demo-slow-failed`: slow start, repository FAILED.
 * - `demo-slow-no-fields`: slow start, session status without `workspace_status` (tolerance of a backend that does not send it).
 * - `demo-exhausted`: 409 attempts exhausted. `demo-unavailable`: 503.
 * Any other challenge id behaves like `demo-slow-no-fields`.
 */
const ATTEMPT_OF_CHALLENGE = {
  'demo-slow': 'demo-provisioning',
  'demo-slow-failed': 'demo-failed',
  'demo-slow-no-fields': 'demo-launch',
};

export function registerPracticalLaunchMock(app, requireSession) {
  const base = '/api/practical-challenge';
  const firstRead = new Map();
  for (const prefix of [base, '/api/engine-challenge', '/api/roadmap']) {
    app.use(prefix, (req, res, next) => {
      if (requireSession(req, res)) next();
    });
  }
  app.get('/api/roadmap/courses/:courseId/nodes/:nodeId/eligibility', (req, res) => {
    res.json({
      data: {
        eligible: true,
        reason: null,
        challenge_id: null, // the node's own challenge id is used
        attempt_type: 'NORMAL',
      },
      success: true,
      timestamp: new Date().toISOString(),
    });
  });
  app.post('/api/engine-challenge/challenges/:id/intentos', (req, res) => {
    const challengeId = req.params.id;
    if (challengeId === 'demo-exhausted' || challengeId === 'demo-unavailable') {
      const exhausted = challengeId === 'demo-exhausted';
      return setTimeout(
        () =>
          res.status(exhausted ? 409 : 503).json({
            type: `https://tpi.utn.frc/errors/${exhausted ? 'attempts-exhausted' : 'service-unavailable'}`,
            title: exhausted ? 'Attempts exhausted' : 'Service unavailable',
            status: exhausted ? 409 : 503,
          }),
        1000,
      );
    }
    const attemptId = ATTEMPT_OF_CHALLENGE[challengeId] ?? 'demo-launch';
    // A new start restarts the provisioning clock of the attempt.
    firstRead.delete(attemptId);
    setTimeout(
      () =>
        res.status(201).json({
          attempt_id: attemptId,
          challenge_id: challengeId,
          status: 'STARTED',
        }),
      SLOW_START_MS,
    );
  });
  // The attempt route probes inline support before rendering the desktop launch page.
  app.get(`${base}/attempts/:id/inline`, (req, res) => {
    res.status(409).json({
      type: 'https://tpi.utn.frc/errors/not-inline-attempt',
      title: 'This attempt uses the desktop app',
      status: 409,
    });
  });
  app.get(`${base}/attempts/:id`, (req, res) => {
    res.json({
      id: req.params.id,
      practicalChallengeId: 'demo-challenge',
      challengeTitle: 'Práctica de colecciones · Demo local',
      statement:
        'Implementá una lista de tareas en Java. Agregá, completá y filtrá tareas, y verificá el comportamiento con los tests del proyecto.',
      status: 'STARTED',
      challengeRepositoryUrl: null,
      challengeVersionCommitSha: null,
      creationDatetime: new Date().toISOString(),
    });
  });
  app.get(`${base}/challenges/:id`, (req, res) => {
    res.json({
      id: req.params.id,
      title: 'Práctica de colecciones · Demo local',
      statement:
        'Implementá una lista de tareas en Java. Agregá, completá y filtrá tareas, y verificá el comportamiento con los tests del proyecto.',
      language: 'JAVA',
      difficulty: 'BASIC',
      type: 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
    });
  });
  app.get(`${base}/assessment/attempts/:id/session-status`, (req, res) => {
    const connected = req.params.id === 'demo-connected';
    const closed = req.params.id === 'demo-closed';
    res.json({
      session: closed ? 'ENDED' : connected ? 'ACTIVE' : 'NONE',
      connection: connected ? 'ONLINE' : null,
      closeReason: closed ? 'SUBMIT' : null,
      closedAt: closed ? new Date().toISOString() : null,
      ...workspaceField(req.params.id, firstRead),
    });
  });
  app.post(`${base}/assessment/attempts/:id/pairing-codes`, (req, res) => {
    if (req.params.id === 'demo-error') {
      return res.status(503).json({ type: 'about:blank', title: 'Mock unavailable', status: 503 });
    }
    const code = '7KQX-M2XP';
    // Fictional host: the short commands exist to preview the screen and must not be executed.
    const shortCommands =
      req.params.id === 'demo-no-short'
        ? {}
        : {
            windows_launch_command: `irm 'https://preview.invalid/launch.ps1?code=${code}' | iex`,
            unix_launch_command: `curl -fsSL 'https://preview.invalid/launch.sh?code=${code}' | sh`,
          };
    res.json({
      code,
      expiresAt: new Date(
        Date.now() + (req.params.id === 'demo-expired' ? 5000 : 300000),
      ).toISOString(),
      launchUri: `tpi-assessment://pair?code=${code}`,
      desktopImageRef: `ghcr.io/example/tpi-preview@sha256:${'a'.repeat(64)}`,
      ...shortCommands,
    });
  });
}

/**
 * `workspace_status` of a session status. Only the demo attempts report it, so every other
 * attempt answers exactly as before the field existed:
 * - `demo-provisioning`: PROVISIONING for 6 s after it is first read, then READY.
 * - `demo-failed`: FAILED. `demo-null`: an explicit `null`.
 */
function workspaceField(attemptId, firstRead) {
  if (attemptId === 'demo-failed') return { workspace_status: 'FAILED' };
  if (attemptId === 'demo-null') return { workspace_status: null };
  if (attemptId !== 'demo-provisioning') return {};
  if (!firstRead.has(attemptId)) firstRead.set(attemptId, Date.now());
  const provisioning = Date.now() - firstRead.get(attemptId) < PROVISIONING_MS;
  return { workspace_status: provisioning ? 'PROVISIONING' : 'READY' };
}
