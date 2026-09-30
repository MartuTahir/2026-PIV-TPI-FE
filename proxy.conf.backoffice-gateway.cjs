// Gateway dev profile for the Backoffice (Tema 12) screens.
//
// It reuses the routing of proxy.conf.json and only sends the session and Backoffice
// routes to the real API Gateway, so the admin screens run with a real login instead
// of the fake identity headers of the local profile. The gateway authenticates the
// session cookie and injects the identity itself.
//
// The gateway only exposes the Backoffice under /api/backoffice/**, which is the prefix
// the screens call. The legacy /api/administration and /api/reports prefixes are sent to
// the gateway untouched (no rewrite), so they never reach a micro with fixed headers.
//
// It targets the local gateway (http://localhost:8080, same as the /api fallback of
// proxy.conf.json). Set GATEWAY_URL to use another gateway host.
//
// Run it with:
//   npx ng serve --proxy-config proxy.conf.backoffice-gateway.cjs
// Another gateway, from Git Bash:
//   GATEWAY_URL=http://<gateway-host>:8080 npx ng serve --proxy-config proxy.conf.backoffice-gateway.cjs
// Another gateway, from PowerShell:
//   $env:GATEWAY_URL="http://<gateway-host>:8080"; npx ng serve --proxy-config proxy.conf.backoffice-gateway.cjs
const base = require('./proxy.conf.json');

const gatewayUrl = process.env.GATEWAY_URL || 'http://localhost:8080';

const toGateway = pathRewrite => ({
  target: gatewayUrl,
  secure: false,
  changeOrigin: true,
  // Keeps the session cookies on the dev server host instead of the gateway domain.
  cookieDomainRewrite: { '*': '' },
  logLevel: 'debug',
  ...(pathRewrite ? { pathRewrite } : {}),
});

// Only existing keys are overridden, so their order is kept and the /api fallback stays last.
module.exports = {
  ...base,
  '/api/users': toGateway(),
  '/api/administration': toGateway(),
  '/api/reports': toGateway(),
  '/api/backoffice': toGateway(),
};
