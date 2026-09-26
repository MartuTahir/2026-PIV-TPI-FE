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

app.listen(PORT, () => {
  console.log(`🔐 Dummy auth mock server running at http://localhost:${PORT}`);
  console.log('   Seeded login: admin@utn.edu.ar / admin123');
});
