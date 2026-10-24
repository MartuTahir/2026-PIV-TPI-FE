// Local dev proxy. `/api/notifications` (chat, bell, SSE and STOMP) needs the
// gateway identity headers. The browser cannot set them on WebSocket or EventSource,
// so this reads the session cookies published by `publishDevGatewayIdentity`.
const base = require('./proxy.conf.json');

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
  const userId = readCookie(req.headers.cookie, 'fu_dev_uid');
  if (!userId) return;
  const roles = readCookie(req.headers.cookie, 'fu_dev_roles') || 'STUDENT';
  proxyReq.setHeader('X-Principal-Type', 'user');
  proxyReq.setHeader('X-User-Id', userId);
  proxyReq.setHeader('X-User-Roles', roles);
}

const notifications = base['/api/notifications'];
if (notifications) {
  const previous = notifications.configure;
  notifications.configure = proxy => {
    if (typeof previous === 'function') previous(proxy);
    proxy.on('proxyReq', applyIdentity);
    proxy.on('proxyReqWs', applyIdentity);
  };
}

module.exports = base;
