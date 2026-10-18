// Isolated P01 preview: all API requests stay on the local mock server.
//
// Two env names configure the mock port here and in mock-server/server.mjs, so both preview recipes
// keep working after the branches meet: MOCK_SERVER_PORT (this launch preview, preferred when both
// are set) and MOCK_AUTH_PORT (the practical authoring preview). Default: 8001.
const port = process.env.MOCK_SERVER_PORT ?? process.env.MOCK_AUTH_PORT ?? '8001';
module.exports = {
  '/api': {
    target: `http://localhost:${port}`,
    secure: false,
    changeOrigin: true,
  },
};
