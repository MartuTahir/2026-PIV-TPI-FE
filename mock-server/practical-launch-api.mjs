/** Local-only launch fixtures. No image is published and no desktop session is created. */
export function registerPracticalLaunchMock(app, requireSession) {
  const base = '/api/practical-challenge';
  app.use(base, (req, res, next) => {
    if (requireSession(req, res)) next();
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
