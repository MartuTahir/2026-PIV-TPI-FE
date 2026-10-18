// Practical-challenge authoring mock profile (instant workspace, professor flow).
//
// Sends every /api request to the local mock server (mock-server/, started on its own port), which
// serves the mock login and, with PRACTICAL_AUTHORING_MOCK=1, the practical-challenge authoring API
// with asynchronous repository provisioning. The target port comes from MOCK_AUTH_PORT.
//
// See mock-server/practical-authoring-api.md for the full recipe.
const port = process.env.MOCK_SERVER_PORT || process.env.MOCK_AUTH_PORT || '8001';

module.exports = {
  '/api': {
    target: `http://localhost:${port}`,
    secure: false,
    changeOrigin: true,
    logLevel: 'debug',
  },
};
