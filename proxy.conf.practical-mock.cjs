// Isolated P01 preview: all API requests stay on the local mock server.
module.exports = {
  '/api': {
    target: `http://localhost:${process.env.MOCK_SERVER_PORT || 8001}`,
    secure: false,
    changeOrigin: true,
  },
};
