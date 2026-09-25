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
 * It also exposes a dev-only `POST /api/v1/dev/practical-attempt` that mocks
 * the Tema 03 opening notice: it creates a challenge and an attempt on the
 * practical-challenge backend and returns the opening identifiers, so the
 * practical workspace can be opened without Tema 03. Set `BE_BASE_URL` to
 * point it to a backend other than http://localhost:8086.
 *
 * A dev launcher page at `GET /dev` drives the different opening scenarios
 * (valid notice, other modalities, invalid notices, ...).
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

/** Base URL of the practical-challenge backend, overridable for local setups. */
const BE_BASE_URL = process.env.BE_BASE_URL ?? 'http://localhost:8086';
const PRACTICAL_BASE_URL = `${BE_BASE_URL}/api/practical-challenge`;

/**
 * Challenge seeded by the dev bootstrap endpoint. It mirrors the practical
 * challenge authoring of Tema 05 (Tema 03 only announces the attempt).
 */
const DEMO_CHALLENGE = {
  title: 'Suma de dos números',
  statement: 'Escribí un programa que sume dos enteros y devuelva el resultado.',
  difficulty: 'BASIC',
  type: 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
  language: 'JAVA',
  courseId: 'curso-prog4-2026',
};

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

/**
 * Dev-only bootstrap: mocks the Tema 03 opening notice by creating a real
 * challenge and attempt on the practical-challenge backend, then returns the
 * opening identifiers so the frontend can open the resolution workspace.
 *
 * It accepts optional body fields to drive scenarios: `type` (challenge
 * modality), `student_id`/`studentId` (attempt owner), `title` and `statement`.
 * The frontend case converter sends the body in snake_case, so both spellings
 * are accepted.
 *
 * It injects the gateway identity headers by hand (PROFESSOR for the authoring
 * call, MS for the notice), which is exactly what production does through the
 * API Gateway. Requires a working Git provider on the backend.
 */
app.post('/api/v1/dev/practical-attempt', async (req, res) => {
  const body = req.body ?? {};
  const challengeId = randomUUID();
  const attemptId = randomUUID();
  const studentId = body.student_id ?? body.studentId ?? 'dev-student-1';
  const challenge = {
    challengeId,
    title: body.title ?? DEMO_CHALLENGE.title,
    statement: body.statement ?? DEMO_CHALLENGE.statement,
    difficulty: DEMO_CHALLENGE.difficulty,
    type: body.type ?? DEMO_CHALLENGE.type,
    language: DEMO_CHALLENGE.language,
    courseId: DEMO_CHALLENGE.courseId,
  };

  try {
    const challengeResponse = await fetch(`${PRACTICAL_BASE_URL}/challenges`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Principal-Type': 'user',
        'X-User-Id': 'prof-1',
        'X-User-Roles': 'PROFESSOR',
      },
      body: JSON.stringify(challenge),
    });

    if (!challengeResponse.ok) {
      res.status(502).json({
        message: 'Could not create the demo challenge',
        status: challengeResponse.status,
        detail: await challengeResponse.text(),
      });
      return;
    }

    const attemptResponse = await fetch(`${PRACTICAL_BASE_URL}/attempts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Principal-Type': 'service',
        'X-Service-Id': 'tema03-mock',
        'X-Service-Scopes': 'MS',
      },
      body: JSON.stringify({ attemptId, practicalChallengeId: challengeId, studentId }),
    });

    if (!attemptResponse.ok) {
      res.status(502).json({
        message: 'Could not create the demo attempt',
        status: attemptResponse.status,
        detail: await attemptResponse.text(),
      });
      return;
    }

    res.status(201).json({ intentoId: attemptId, desafioId: challengeId, alumnoId: studentId });
  } catch (error) {
    res.status(502).json({
      message: 'The practical-challenge backend is not reachable',
      detail: String(error),
    });
  }
});

/** In-memory tutor sessions per attempt: attemptId -> sessionId. */
const tutorSessions = new Map();

app.get('/api/practical-challenge/attempts/:attemptId/tutor/session', (req, res) => {
  const { attemptId } = req.params;
  const sessionId = tutorSessions.get(attemptId);
  if (!sessionId) {
    res.status(409).json({
      timestamp: new Date().toISOString(),
      status: 409,
      error: 'Conflict',
      message: `The attempt ${attemptId} does not have an initialized tutor session`,
    });
    return;
  }
  res.status(200).json({ attemptId, sessionId });
});

app.post('/api/practical-challenge/attempts/:attemptId/tutor/session', (req, res) => {
  const { attemptId } = req.params;
  let sessionId = tutorSessions.get(attemptId);
  if (!sessionId) {
    sessionId = `fake-tutor-session-${randomUUID()}`;
    tutorSessions.set(attemptId, sessionId);
  }
  res.status(200).json({ attemptId, sessionId });
});

app.post('/api/practical-challenge/attempts/:attemptId/tutor/messages', (req, res) => {
  const { attemptId } = req.params;
  const sessionId = tutorSessions.get(attemptId);
  if (!sessionId) {
    res.status(409).json({
      timestamp: new Date().toISOString(),
      status: 409,
      error: 'Conflict',
      message: `The attempt ${attemptId} does not have an initialized tutor session`,
    });
    return;
  }
  const { content } = req.body ?? {};
  res.status(200).json({
    messageId: `fake-tutor-message-${randomUUID()}`,
    sessionId,
    role: 'TUTOR',
    content: `[Mock Tutor] Recibí tu consulta: "${content ?? ''}". Pensá en cómo descomponer el problema en partes más pequeñas antes de codificar.`,
    createdAt: new Date().toISOString(),
  });
});

app.get('/dev', async (req, res) => {
  try {
    const html = await readFile(path.join(__dirname, 'dev-launcher.html'), 'utf-8');
    res.type('html').send(html);
  } catch (error) {
    res.status(500).send(`Could not load the dev launcher: ${error}`);
  }
});

app.listen(PORT, () => {
  console.log(`Dummy auth mock server running at http://localhost:${PORT}`);
  console.log(`   Dev launcher: http://localhost:${PORT}/dev`);
  console.log('   Seeded login: admin@utn.edu.ar / admin123');
});
