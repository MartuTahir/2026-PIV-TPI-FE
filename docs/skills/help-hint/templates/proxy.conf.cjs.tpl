// Test proxy, kept OUTSIDE the repository: sends every /api call to the simulated backend.
// Use it with: npx ng serve --port 4313 --no-open --proxy-config <path>/proxy.conf.cjs
module.exports = {
  '/api': {
    target: 'http://127.0.0.1:8099',
    secure: false,
    changeOrigin: true,
    logLevel: 'warn',
  },
};
