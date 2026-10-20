// Auto-grading mock profile for the "Ejecución y límites" screen (HU-8.3-T9 / #847).
//
// It reuses the routing of proxy.conf.json and sends /api/sandbox and /api/practical-challenge
// to the local mock server (mock-server/, port 8001), the same one that serves the mock login.
//
// Run, in two terminals:
//   npm run mock:auth          (login + auto-grading mock; see mock-server/auto-grading-api.mjs)
//   npm run dev:auto-grading   (this profile)
// Challenge IDs: authoring-ok (valid), authoring-sum-90 (POINTS_SUM), authoring-overlap (OVERLAP),
// authoring-403 (forbidden), authoring-500 (internal error), authoring-slow (delayed answer).
const base = require('./proxy.conf.json');

const { '/api': fallback, ...routes } = base;

module.exports = {
  ...routes,
  '/api/sandbox': {
    target: 'http://localhost:8001',
    secure: false,
    changeOrigin: true,
    logLevel: 'debug',
  },
  '/api/practical-challenge': {
    target: 'http://localhost:8001',
    secure: false,
    changeOrigin: true,
    logLevel: 'debug',
  },
  '/api': fallback,
};
