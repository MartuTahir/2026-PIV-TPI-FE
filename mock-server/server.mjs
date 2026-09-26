/**
 * Minimal dummy Auth mock server for local development ONLY.
 *
 * It exists purely so students can exercise the full login flow
 * (login -> session cookie -> navbar -> logout) before the real Auth
 * microservice (Tema 01 - Identidad y Usuarios) is built. It is wired
 * through `proxy.conf.json` (`/api/v1/auth` -> http://localhost:8001),
 * so Angular never needs to know it exists.
 *
 * Response bodies use snake_case keys on purpose: the app's
 * `caseConverterInterceptor` converts them to camelCase automatically,
 * matching the `User` model.
 *
 * Seeded credentials (see db.json): admin@utn.edu.ar / admin123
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

/** In-memory session store: sessionToken -> userId. Reset on server restart. */
const sessions = new Map();

async function loadUsers() {
  const raw = await readFile(DB_PATH, 'utf-8');
  return JSON.parse(raw).users;
}

function toSafeUser(user) {
  const { password: _password, ...safeUser } = user;
  return safeUser;
}

const app = express();
app.use(express.json());
app.use(cookieParser());

app.post('/api/v1/auth/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  const users = await loadUsers();
  const user = users.find(u => u.email === email && u.password === password);

  if (!user) {
    res.status(401).json({ message: 'Invalid credentials' });
    return;
  }

  const sessionToken = randomUUID();
  sessions.set(sessionToken, user.id);
  res.cookie(SESSION_COOKIE, sessionToken, { httpOnly: true, sameSite: 'strict' });
  res.status(200).json(toSafeUser(user));
});

app.get('/api/v1/auth/me', async (req, res) => {
  const sessionToken = req.cookies[SESSION_COOKIE];
  const userId = sessionToken ? sessions.get(sessionToken) : undefined;

  if (!userId) {
    res.status(401).json({ message: 'Not authenticated' });
    return;
  }

  const users = await loadUsers();
  const user = users.find(u => u.id === userId);
  if (!user) {
    res.status(401).json({ message: 'Not authenticated' });
    return;
  }

  res.status(200).json(toSafeUser(user));
});

app.post('/api/v1/auth/logout', (req, res) => {
  const sessionToken = req.cookies[SESSION_COOKIE];
  if (sessionToken) {
    sessions.delete(sessionToken);
  }
  res.clearCookie(SESSION_COOKIE);
  res.status(204).end();
});

// --- Mock endpoints for Courses and Cohorts ---

const MOCK_COHORTS = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    professorRole: 'PROFESSOR',
    invitationCode: 'PROG4-2026',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    courseBaseName: 'Bases de Datos I',
    status: 'ACTIVE',
    startDate: '2026-03-15',
    endDate: '2026-07-30',
    professorRole: 'PROFESSOR_READ_ONLY',
    invitationCode: 'BD1-2026',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    courseBaseName: 'Sistemas Operativos',
    status: 'DRAFT',
    startDate: '2026-08-01',
    endDate: '2026-11-30',
    professorRole: 'MANAGER',
    invitationCode: 'SO-2026',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    courseBaseName: 'Laboratorio de Computación III',
    status: 'ARCHIVED',
    startDate: '2025-08-01',
    endDate: '2025-11-30',
    professorRole: 'PROFESSOR',
    invitationCode: 'LAB3-2025',
  },
];

app.get('/api/course/course-cohorts/me', (req, res) => {
  const status = req.query.status;
  const page = parseInt(req.query.page || '0', 10);
  const size = parseInt(req.query.size || '10', 10);

  let filtered = MOCK_COHORTS;
  if (status && status !== 'ALL') {
    filtered = filtered.filter(c => c.status === status);
  }

  const start = page * size;
  const paginated = filtered.slice(start, start + size);

  res.status(200).json({
    content: paginated,
    page,
    size,
    totalElements: filtered.length,
    totalPages: Math.ceil(filtered.length / size) || 1,
  });
});

app.get('/api/course/course-cohorts/:id', (req, res) => {
  const cohort = MOCK_COHORTS.find(c => c.id === req.params.id) || {
    id: req.params.id,
    courseBaseId: 'base-demo',
    courseBaseName: 'Curso de Demostración',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    professorRole: 'PROFESSOR',
    invitationCode: 'DEMO-2026',
  };
  res.status(200).json(cohort);
});

app.get('/api/course/course-cohorts/:id/membership', (req, res) => {
  const cohort = MOCK_COHORTS.find(c => c.id === req.params.id);
  const isReadOnly =
    cohort?.professorRole === 'READ_ONLY' || cohort?.professorRole === 'PROFESSOR_READ_ONLY';
  const isGestor = cohort?.professorRole === 'GESTOR' || cohort?.professorRole === 'MANAGER';

  res.status(200).json({
    courseCohortId: req.params.id,
    role: isGestor ? 'MANAGER' : isReadOnly ? 'PROFESSOR_READ_ONLY' : 'PROFESSOR',
    canRead: true,
    canWrite: !isReadOnly,
  });
});

app.get('/api/course/institution', (req, res) => {
  res.status(200).json({
    id: '11111111-2222-3333-4444-555555555555',
    name: req.query.name || 'Universidad Tecnológica Nacional',
  });
});

app.post('/api/course/course-base', (req, res) => {
  const { name, institutionId, description } = req.body ?? {};
  res.status(201).json({
    id: randomUUID(),
    name: name || 'Nuevo Curso Base',
    institutionId: institutionId || '11111111-2222-3333-4444-555555555555',
    description: description || '',
    createdAt: new Date().toISOString(),
  });
});

app.listen(PORT, () => {
  console.log(`🔐 Dummy auth & courses mock server running at http://localhost:${PORT}`);
  console.log('   Seeded login: admin@utn.edu.ar / admin123');
});
