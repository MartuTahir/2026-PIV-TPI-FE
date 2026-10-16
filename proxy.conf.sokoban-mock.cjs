// Sokoban "code gates" mock profile (G05 practical challenges).
//
// It reuses the routing of proxy.conf.json and only sends /api/practical-challenge to the local mock
// server (mock-server/, port 8001), the same one that serves the mock login. The game is played
// against an in-memory implementation of the backend rules (walls, box push, locked gates, regex
// validation, score), so no microservice is needed.
//
// Run, in two terminals:
//   npm run mock:auth        (login + Sokoban mock; SOKOBAN_MOCK_SCENARIO=not-configured|mismatch|error500 to
//                             force a state for every challenge, SOKOBAN_MOCK_DELAY_MS to slow the answers)
//   npm run dev:sokoban-mock (this profile)
// Then log in as alumno@frc.utn.edu.ar / alumno123 (2FA code 000000) and open
// /challenges/practical/sokoban/<any-id>. Special ids reach each state without restarting:
//   00000000-0000-4000-8000-000000000404  level not configured
//   00000000-0000-4000-8000-000000000409  every gate attempt answers 409 gate-position-mismatch
//   00000000-0000-4000-8000-000000000500  every request fails with 500
//   00000000-0000-4000-8000-0000000000a1  the attempt starts already solved
const base = require('./proxy.conf.json');

// The /api fallback is taken out and put back last, so /api/practical-challenge is reached before it.
const { '/api': fallback, ...routes } = base;

module.exports = {
  ...routes,
  '/api/practical-challenge': {
    target: 'http://localhost:8001',
    secure: false,
    changeOrigin: true,
    logLevel: 'debug',
  },
  '/api': fallback,
};
