// Dev proxy that routes to the shared platform gateway (Tema 11 chat/notifications included).
// Usage:
//   npx ng serve --port 4200 --proxy-config proxy.conf.platform.cjs
//   GATEWAY_URL=http://tpi-plataforma.tail767776.ts.net npx ng serve --port 4200 --proxy-config proxy.conf.platform.cjs
const base = require('./proxy.conf.json');

const gatewayHost = process.env.GATEWAY_HOST || 'tpi-plataforma.tail767776.ts.net';
const gatewayUrl = process.env.GATEWAY_URL || 'http://100.92.236.38';

function readCookie(header, name) {
  const source = String(header || '');
  for (const part of source.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    return decodeURIComponent(part.slice(separator + 1).trim());
  }
  return '';
}

function applyIdentity(proxyReq, req) {
  proxyReq.setHeader('Host', gatewayHost);
  const userId = readCookie(req.headers.cookie, 'fu_dev_uid');
  if (!userId) return;
  const roles = readCookie(req.headers.cookie, 'fu_dev_roles') || 'STUDENT';
  proxyReq.setHeader('X-Principal-Type', 'user');
  proxyReq.setHeader('X-User-Id', userId);
  proxyReq.setHeader('X-User-Roles', roles);
}

const toGateway = extra => ({
  target: gatewayUrl,
  secure: false,
  changeOrigin: true,
  cookieDomainRewrite: { '*': '' },
  logLevel: 'debug',
  ...extra,
});

// Route everything to the platform gateway so the local FE sees the same backend as the platform.
const { '/api': _fallback, ..._rest } = base;

module.exports = {
  '/api': {
    ...toGateway({ ws: true }),
    configure: proxy => {
      proxy.on('proxyReq', applyIdentity);
      proxy.on('proxyReqWs', applyIdentity);
    },
  },
};
