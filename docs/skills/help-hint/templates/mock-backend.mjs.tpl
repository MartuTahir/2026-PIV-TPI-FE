// Simulated backend to look at a screen in the REAL app. Keep it OUTSIDE the repository: it is not
// part of the product and nothing here changes a dependency.
//
//   node mock-backend.mjs                      (port 8099)
//   npx ng serve --port 4313 --no-open --proxy-config <path>/proxy.conf.cjs
//   curl "http://127.0.0.1:8099/__scenario?name=extreme"      (normal | extreme | empty | error)
//
// Copy this file, fill the routes of YOUR feature (see "TODO"), and invent the data. Every request
// without a route is printed with "✘", so you can see what the screen still asks for.
import http from 'node:http';

const PORT = 8099;
let scenario = 'normal';

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = url.pathname;
  const log = tag => console.log(`${tag} ${req.method} ${path}${url.search}`);

  // ---- Scenarios for extreme cases (long names, huge numbers, empty, server error) ----
  if (path === '/__scenario') {
    scenario = url.searchParams.get('name') ?? 'normal';
    return json(res, 200, { scenario });
  }

  // ---- Session: the app restores it on start (GET /me, then POST refresh) ----
  if (path === '/api/users/me' && req.method === 'GET') {
    log('✔');
    return json(res, 200, {
      id: '5b1f0a52-7c1e-4d0a-9a55-0d6f6c2b7a10',
      firstNames: 'Test',
      lastNames: 'Student',
      legajo: '000000',
      email: 'student.test@example.com',
      role: 'STUDENT', // change it to look at the screen as another role
      accountStatus: 'ACTIVE',
      mustChangePassword: false,
      firstLogin: false,
      guidedTourCompleted: true,
      avatarRef: null,
      avatarUrl: null,
    });
  }
  if (path === '/api/users/public/auth/refresh') {
    log('✔');
    return json(res, 200, { expiresIn: 3600 });
  }

  // ---- Top bar: empty answers so the shell does not complain ----
  if (path === '/api/notifications/unread-count') return json(res, 200, { count: 0 });
  if (path === '/api/notifications/stream') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    res.write(': connected\n\n');
    return; // left open on purpose
  }
  if (path === '/api/notifications' || path.startsWith('/api/course/course-cohorts/me')) {
    return json(res, 200, { content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
  }

  // ---- TODO: the routes of your feature. Use the paths and shapes of its data-access layer. ----
  // if (path === '/api/<service>/<resource>') {
  //   log('✔');
  //   if (scenario === 'error') return json(res, 500, { error: 'INTERNAL_ERROR' });
  //   if (scenario === 'empty') return json(res, 200, []);
  //   if (scenario === 'extreme') return json(res, 200, [ /* long names, 8-digit numbers, 100+ rows */ ]);
  //   return json(res, 200, [ /* normal data */ ]);
  // }

  log('✘ no route');
  return req.method === 'GET' ? json(res, 404, { message: 'mock: no route', path }) : json(res, 200, {});
});

server.listen(PORT, '127.0.0.1', () => console.log(`Simulated backend on http://127.0.0.1:${PORT}`));
