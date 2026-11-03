// CSAT / NPS KPI mock profile for the Backoffice "KPIs de satisfacción" screen (Tema 12).
//
// It reuses the routing of proxy.conf.json and only sends the platform KPI endpoint to the local
// mock server (mock-server/, port 8001), the same one that serves the mock login. The rest of
// /api/backoffice still goes where proxy.conf.json sends it. The KPI route goes first: the proxy
// takes the first rule that matches, and /api/backoffice would otherwise capture it.
//
// Run, in two terminals:
//   npm run mock:auth      (login + KPI mock)
//   npm run dev:kpi-mock   (this profile)
// Then log in as admin@utn.edu.ar / admin123 (2FA code 000000) and open /admin/reports/kpis.
const base = require('./proxy.conf.json');

module.exports = {
  '/api/backoffice/reports/platform': {
    target: 'http://localhost:8001',
    secure: false,
    changeOrigin: true,
    logLevel: 'debug',
  },
  ...base,
};
