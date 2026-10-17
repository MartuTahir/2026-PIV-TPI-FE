// Test tree mock profile for the auto-grading "2. PRUEBAS" section (HU-8.3-T6).
//
// It reuses the routing of proxy.conf.json and only sends the test tree of a challenge
// (GET /api/engine-challenge/challenges/:id/test-tree) to the local mock server (mock-server/,
// port 8001), the same one that serves the mock login. Every other engine-challenge call keeps its
// normal route. The key starts with `^`, so the dev server takes it as a regular expression; it has
// no `$` because the request URL carries the `?profile=` query.
//
// Run, in two terminals:
//   npm run mock:auth        (login + test tree mock; see mock-server/test-tree-api.mjs)
//   npx ng serve --port 4200 --proxy-config proxy.conf.test-tree.cjs    (this profile)
// Challenge ids tree-empty, tree-404, tree-500 and tree-slow show the other states; any other id
// gets the java21-junit tree.
const base = require('./proxy.conf.json');

// The /api fallback is taken out and put back last, so the test tree route is reached before it.
const { '/api': fallback, ...routes } = base;

module.exports = {
  '^/api/engine-challenge/challenges/[^/?]+/test-tree': {
    target: 'http://localhost:8001',
    secure: false,
    changeOrigin: true,
    logLevel: 'debug',
  },
  ...routes,
  '/api': fallback,
};
