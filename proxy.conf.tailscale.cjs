// Run Angular on Windows while the local front Nginx forwards requests through the Tailscale mesh.
// front-local publishes Nginx at 127.0.0.1:8000 by default; keep this pointed at that local edge,
// never at a microservice or a Tailscale address.
const NGINX = 'http://localhost:8000';

const proxyOptions = {
  target: NGINX,
  changeOrigin: true,
  secure: false,
  logLevel: 'warn',
};

module.exports = {
  '/api': { ...proxyOptions },
  '/.well-known': { ...proxyOptions },
  '/_s3': { ...proxyOptions },
};
