// Mock dev profile for G05 (Tema 05 — Desafíos Prácticos).
//
// It points the practical-challenge routes at the local mock server
// (mock-server/, port 8001) instead of the backend. The mock fakes the
// evaluation-result endpoint and forwards every other practical request to the
// real backend, so the whole workspace keeps working while the backend cannot
// serve evaluation results yet.
//
// Run it with:
//   npm run dev:mock
//
// Auth already points at the mock (see proxy.conf.json), so the same process
// serves login and the practical fallback.
const base = require('./proxy.conf.json');

module.exports = {
  ...base,
  '/api/practical-challenge': {
    ...base['/api/practical-challenge'],
    target: 'http://localhost:8001',
  },
};
