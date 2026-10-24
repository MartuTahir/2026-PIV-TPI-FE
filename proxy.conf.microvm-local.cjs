// Local profile to try the practical launch against a Tema 05 backend running on this machine, with the
// Desktop that runs a microVM (or the container one).
//
// It reuses the routing of proxy.conf.json and only points the practical-challenge routes at the local
// backend, as the student the backend's `POST /demo/attempts` and `mint-pairing-code.sh` use. The login
// still goes through the auth mock (`npm run mock:auth`).
//
// Run it with:
//   npx ng serve --port 4200 --proxy-config proxy.conf.microvm-local.cjs
//
// PRACTICAL_CHALLENGE_TARGET changes the backend (default http://127.0.0.1:8094). In production the API
// Gateway injects the identity from the session, so this profile only exists for local development.
const base = require('./proxy.conf.json');

module.exports = {
  ...base,
  '/api/practical-challenge': {
    ...base['/api/practical-challenge'],
    target: process.env.PRACTICAL_CHALLENGE_TARGET || 'http://127.0.0.1:8094',
    headers: {
      'X-Principal-Type': 'user',
      'X-User-Id': 'd3300000-0000-4000-8000-0000000000a1',
      'X-User-Roles': 'STUDENT',
    },
  },
};
