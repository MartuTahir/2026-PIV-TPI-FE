// Mesh dev profile for the Backoffice (Tema 12) screens.
//
// Same as proxy.conf.backoffice-gateway.cjs, but the default gateway is the one of the
// team tailnet instead of http://localhost:8080. The Backoffice routes go through the
// real API Gateway, which authenticates the session and injects the identity, so the
// shared mesh instance never receives identity headers chosen by the client.
//
// Requires this machine to be joined to the team tailnet (tail767776.ts.net) and a real
// Tema 01 account to log in. proxy.conf.json stays the default and keeps localhost:8012.
//
// Run it with:
//   npm run dev:backoffice-mesh
// GATEWAY_URL still overrides the gateway host, as in the gateway profile.
process.env.GATEWAY_URL ??= 'http://tpi-plataforma.tail767776.ts.net:8080';

module.exports = require('./proxy.conf.backoffice-gateway.cjs');
