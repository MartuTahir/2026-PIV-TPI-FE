/**
 * Minimal dummy Users mock server for local development ONLY.
 *
 * It exists so students can exercise the full auth flow (login -> 2FA ->
 * session cookie -> navbar -> logout) plus the admin/whitelist/profile
 * screens before the real Users microservice (Tema 01 - Identidad y
 * Usuarios) is built or reachable. It is wired through `proxy.conf.json`
 * (`/api/users` -> http://localhost:8001), so Angular never needs to know
 * it exists — it always calls the paths in `core/config/api.config.ts`.
 *
 * Request/response bodies use snake_case keys on purpose: the app's
 * `caseConverterInterceptor` converts outgoing bodies to snake_case and
 * incoming ones back to camelCase automatically. Error bodies are the
 * exception — they must already be camelCase `ProblemDetails`, since that
 * interceptor only rewrites successful (2xx) responses.
 *
 * State lives in memory only, seeded from db.json on startup: anything
 * created/deleted through the app (new admins, whitelist entries, role
 * changes, ...) resets on restart. db.json itself is never written back to.
 *
 * Seeded credentials (see db.json):
 *   admin@utn.edu.ar       / admin123     (ADMIN)
 *   profesor@utn.edu.ar    / profesor123  (PROFESSOR)
 *   gestor@utn.edu.ar      / gestor123    (GESTOR)
 *   alumno@frc.utn.edu.ar  / alumno123    (STUDENT)
 *
 * The 2FA code for every login is printed to this server's console. There's
 * also a fixed bypass code (000000) so you don't have to keep switching
 * terminals during a demo.
 *
 * Run with: npm run mock:auth
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, 'db.json');
const PORT = 8001;
const SESSION_COOKIE = 'tpi_session';
const BYPASS_2FA_CODE = '000000';
const SESSION_TTL_SECONDS = 60 * 60;

/** sessionToken -> userId. Reset on server restart. */
const sessions = new Map();
/** challengeId -> { userId, code }. Reset on server restart. */
const challenges = new Map();

let db;

async function loadDb() {
  const raw = await readFile(DB_PATH, 'utf-8');
  db = JSON.parse(raw);
}

function saveUser(user) {
  const index = db.users.findIndex(u => u.id === user.id);
  if (index === -1) db.users.push(user);
  else db.users[index] = user;
}

function toMeResponse(user) {
  const { password: _password, ...rest } = user;
  return rest;
}

function toAdminUser(user) {
  return {
    id: user.id,
    first_names: user.first_names,
    last_names: user.last_names,
    email: user.email,
    role: user.role,
    account_status: user.account_status,
    legajo: user.legajo,
    created_at: user.created_at,
  };
}

function sendProblem(res, status, slug, detail) {
  res.status(status).json({
    type: `https://tpi.utn.edu.ar/errors/${slug}`,
    title: slug,
    status,
    detail,
    instance: '',
    requestId: randomUUID(),
  });
}

function requireSession(req, res) {
  const sessionToken = req.cookies[SESSION_COOKIE];
  const userId = sessionToken ? sessions.get(sessionToken) : undefined;
  const user = userId ? db.users.find(u => u.id === userId) : undefined;
  if (!user) {
    sendProblem(res, 401, 'not-authenticated', 'No hay una sesión activa.');
    return null;
  }
  return user;
}

function issueSession(res, userId) {
  const sessionToken = randomUUID();
  sessions.set(sessionToken, userId);
  res.cookie(SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: SESSION_TTL_SECONDS * 1000,
  });
}

const app = express();
app.use(express.json());
app.use(cookieParser());

// Users requests skip the front's case conversion (SKIP_CASE_CONVERSION, like the real
// camelCase users service), others don't. Accept both: bodies in as snake_case, out as camelCase.
const toSnake = key => key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
const toCamel = key => key.replace(/_([a-z0-9])/g, (_, letter) => letter.toUpperCase());
const deepKeys = (value, rename) =>
  Array.isArray(value)
    ? value.map(item => deepKeys(item, rename))
    : value && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value).map(([k, v]) => [rename(k), deepKeys(v, rename)]))
      : value;
app.use((req, res, next) => {
  if (req.body && typeof req.body === 'object') req.body = deepKeys(req.body, toSnake);
  const json = res.json.bind(res);
  res.json = body => json(deepKeys(body, toCamel));
  next();
});

// --- Auth: login -> 2FA -> session -------------------------------------

app.post('/api/users/public/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  const user = db.users.find(u => u.email === email && u.password === password);

  if (!user) {
    sendProblem(res, 401, 'invalid-credentials', 'Email o contraseña incorrectos.');
    return;
  }

  const challengeId = randomUUID();
  const code = String(Math.floor(100000 + Math.random() * 900000));
  challenges.set(challengeId, { userId: user.id, code });

  console.log(`🔐 2FA code for ${user.email}: ${code}  (or use bypass ${BYPASS_2FA_CODE})`);
  res
    .status(200)
    .json({ challengeId, challenge_id: challengeId, message: 'Te enviamos un código por email.' });
});

app.post('/api/users/public/auth/2fa/verify', (req, res) => {
  const { code } = req.body ?? {};
  const challenge_id = req.body?.challengeId ?? req.body?.challenge_id;
  const challenge = challenge_id ? challenges.get(challenge_id) : undefined;

  if (!challenge || (code !== challenge.code && code !== BYPASS_2FA_CODE)) {
    sendProblem(res, 401, 'invalid-code', 'El código de verificación es incorrecto o venció.');
    return;
  }

  challenges.delete(challenge_id);
  issueSession(res, challenge.userId);
  res.status(200).json({ expires_in: SESSION_TTL_SECONDS });
});

app.post('/api/users/public/auth/refresh', (req, res) => {
  const user = requireSession(req, res);
  if (!user) return;
  issueSession(res, user.id);
  res.status(200).json({ expires_in: SESSION_TTL_SECONDS });
});

app.post('/api/users/auth/logout', (req, res) => {
  const sessionToken = req.cookies[SESSION_COOKIE];
  if (sessionToken) sessions.delete(sessionToken);
  res.clearCookie(SESSION_COOKIE);
  res.status(204).end();
});

app.get('/api/users/me', (req, res) => {
  const user = requireSession(req, res);
  if (!user) return;
  res.status(200).json(toMeResponse(user));
});

app.get('/api/users/public/legal/terms', (_req, res) => {
  res.status(200).json(db.terms);
});

app.get('/api/users/profile/:id', (req, res) => {
  const user = db.users.find(u => u.id === req.params.id);
  if (!user) {
    sendProblem(res, 404, 'route-not-found', 'Perfil no encontrado.');
    return;
  }
  res.status(200).json({
    id: user.id,
    first_names: user.first_names,
    last_names: user.last_names,
    github_username: user.github_username,
    avatar_ref: user.avatar_ref ?? null,
  });
});

// --- Admin: user directory ----------------------------------------------

app.get('/api/users', (req, res) => {
  if (!requireSession(req, res)) return;
  res.status(200).json(db.users.map(toAdminUser));
});

app.post('/api/users', (req, res) => {
  if (!requireSession(req, res)) return;
  const { first_names, last_names, email, password } = req.body ?? {};
  const user = {
    id: randomUUID(),
    email,
    password,
    first_names,
    last_names,
    role: 'ADMIN',
    account_status: 'ACTIVE',
    must_change_password: true,
    first_login: false,
    guided_tour_completed: true,
    email_verified: true,
    created_at: new Date().toISOString(),
  };
  saveUser(user);
  res.status(201).json(toAdminUser(user));
});

app.delete('/api/users/:id', (req, res) => {
  if (!requireSession(req, res)) return;
  const remainingAdmins = db.users.filter(u => u.role === 'ADMIN' && u.id !== req.params.id);
  const target = db.users.find(u => u.id === req.params.id);
  if (target?.role === 'ADMIN' && remainingAdmins.length === 0) {
    sendProblem(res, 409, 'last-admin', 'No se puede eliminar al último administrador.');
    return;
  }
  db.users = db.users.filter(u => u.id !== req.params.id);
  res.status(204).end();
});

app.patch('/api/users/:id/role', (req, res) => {
  if (!requireSession(req, res)) return;
  const user = db.users.find(u => u.id === req.params.id);
  if (!user) {
    sendProblem(res, 404, 'route-not-found', 'Usuario no encontrado.');
    return;
  }
  const [role] = req.body?.roles ?? [];
  if (role) user.role = role;
  res.status(200).json(toAdminUser(user));
});

// --- Whitelist ------------------------------------------------------------

app.get('/api/users/whitelist', (req, res) => {
  if (!requireSession(req, res)) return;
  const rawPage = req.query.page ?? '0';
  const rawSize = req.query.size ?? '10';
  const page = Number(rawPage);
  const size = Number(rawSize);
  if (
    typeof rawPage !== 'string' ||
    !/^[+-]?\d+$/.test(rawPage) ||
    !Number.isInteger(page) ||
    page < 0 ||
    page * 10 > 2147483647
  ) {
    sendProblem(
      res.type('application/problem+json'),
      400,
      'validation',
      'Page must be a valid non-negative page index.',
    );
    return;
  }
  if (typeof rawSize !== 'string' || !/^[+-]?\d+$/.test(rawSize) || size !== 10) {
    sendProblem(res.type('application/problem+json'), 400, 'validation', 'Page size must be 10.');
    return;
  }
  const totalElements = db.whitelist.length;
  const totalPages = Math.ceil(totalElements / size);
  if (page > 0 && page >= totalPages) {
    sendProblem(
      res.type('application/problem+json'),
      400,
      'validation',
      'Requested page is out of range.',
    );
    return;
  }
  // This development-only fixture is already in memory; the production API pages in MySQL.
  const ordered = [...db.whitelist].sort(
    (left, right) =>
      Date.parse(right.created_at) - Date.parse(left.created_at) || right.id.localeCompare(left.id),
  );
  res.status(200).json({
    content: ordered.slice(page * size, (page + 1) * size).map(entry => ({
      id: entry.id,
      email: entry.email,
      role: entry.role,
      createdAt: entry.created_at,
    })),
    page,
    size,
    totalElements,
    totalPages,
  });
});

app.post('/api/users/whitelist', (req, res) => {
  if (!requireSession(req, res)) return;
  const entry = {
    id: randomUUID(),
    email: req.body?.email,
    role: req.body?.role,
    created_at: new Date().toISOString(),
  };
  db.whitelist.push(entry);
  res.status(201).json(entry);
});

app.delete('/api/users/whitelist/:id', (req, res) => {
  if (!requireSession(req, res)) return;
  db.whitelist = db.whitelist.filter(entry => entry.id !== req.params.id);
  res.status(204).end();
});

app.get('/api/users/whitelist/requests', (req, res) => {
  if (!requireSession(req, res)) return;
  res.status(200).json(db.whitelistRequests);
});

app.post('/api/users/whitelist/requests', (req, res) => {
  const user = requireSession(req, res);
  if (!user) return;
  const request = {
    id: randomUUID(),
    email: req.body?.email,
    requested_by: user.id,
    status: 'PENDING',
    reason: req.body?.reason,
    created_at: new Date().toISOString(),
  };
  db.whitelistRequests.push(request);
  res.status(201).json(request);
});

app.patch('/api/users/whitelist/requests/:id', (req, res) => {
  if (!requireSession(req, res)) return;
  const request = db.whitelistRequests.find(r => r.id === req.params.id);
  if (!request) {
    sendProblem(res, 404, 'route-not-found', 'Solicitud no encontrada.');
    return;
  }
  request.status = req.body?.approve ? 'APPROVED' : 'REJECTED';
  request.rejection_reason = req.body?.approve ? undefined : req.body?.rejection_reason;
  request.reviewed_at = new Date().toISOString();
  res.status(200).json(request);
});

await loadDb();
app.listen(PORT, () => {
  console.log(`🔐 Dummy users mock server running at http://localhost:${PORT}`);
  console.log('   admin@utn.edu.ar / admin123 · profesor@utn.edu.ar / profesor123');
  console.log('   gestor@utn.edu.ar / gestor123 · alumno@frc.utn.edu.ar / alumno123');
  console.log(`   2FA bypass code: ${BYPASS_2FA_CODE}`);
});
