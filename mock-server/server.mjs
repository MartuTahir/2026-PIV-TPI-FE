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
 * It forwards every practical-challenge request to the real backend, so the
 * submitted workspace presents the evaluation flow served by the service's
 * correction endpoint.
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

/**
 * Id of the demo challenge. It matches the fixed suite the backend's local
 * evaluation provider serves (`demo-sum`), so the dev demo can be evaluated end
 * to end without a custom test suite. Reusing it makes the launcher idempotent:
 * a second run reuses the existing challenge.
 */
const DEMO_CHALLENGE_ID = 'demo-sum';

/**
 * Editor root the backend commits under. It matches the backend default
 * (`app.git.editor-root`), overridable when a local setup changes it.
 */
const EDITOR_ROOT = process.env.EDITOR_ROOT ?? 'template';

/**
 * Solution seeded when the demo challenge has no template content, so the
 * workspace can be edited, delivered and evaluated from the IDE. It reads two
 * integers and prints their sum, matching the fixed suite the backend serves
 * for the `demo-sum` challenge. The submit endpoint requires at least one file,
 * and every path must live under the editor root.
 */
const DEMO_SOLUTION_FILES = [
  {
    path: `${EDITOR_ROOT}/src/Main.java`,
    content:
      'import java.util.Scanner;\n' +
      '\n' +
      'public class Main {\n' +
      '    public static void main(String[] args) {\n' +
      '        Scanner in = new Scanner(System.in);\n' +
      '        System.out.println(in.nextInt() + in.nextInt());\n' +
      '    }\n' +
      '}\n',
  },
];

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
 * Whether the fixed demo challenge already exists on the backend, so a re-run
 * of the launcher reuses it instead of trying to create it again.
 * @param {string} challengeId the requested challenge id
 * @param {Record<string, string>} headers the identity headers of the creator
 * @returns {Promise<boolean>} whether the demo challenge exists
 */
async function demoChallengeExists(challengeId, headers) {
  if (challengeId !== DEMO_CHALLENGE_ID) {
    return false;
  }
  const response = await fetch(`${PRACTICAL_BASE_URL}/challenges/${challengeId}`, { headers });
  return response.ok;
}

/**
 * Dev-only bootstrap: mocks the Tema 03 opening notice by creating a real
 * challenge and attempt on the practical-challenge backend, then returns the
 * opening identifiers so the frontend can open the resolution workspace.
 *
 * It accepts optional body fields to drive scenarios: `type` (challenge
 * modality), `student_id`/`studentId` (attempt owner), `title` and `statement`.
 * The frontend case converter sends the body in snake_case, so both spellings
 * are accepted. When `seed` is truthy it seeds a starter file so the IDE opens
 * editable and the delivery can be exercised in one flow.
 *
 * It injects the gateway identity headers by hand (PROFESSOR for the authoring
 * call, MS for the notice), which is exactly what production does through the
 * API Gateway. Requires a working Git provider on the backend.
 */
app.post('/api/v1/dev/practical-attempt', async (req, res) => {
  const body = req.body ?? {};
  const challengeId = body.challenge_id ?? body.challengeId ?? randomUUID();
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
  const creatorHeaders = {
    'Content-Type': 'application/json',
    'X-Principal-Type': 'user',
    'X-User-Id': 'prof-1',
    'X-User-Roles': 'PROFESSOR',
  };

  try {
    const reused = await demoChallengeExists(challengeId, creatorHeaders);
    const challengeResponse = reused
      ? undefined
      : await fetch(`${PRACTICAL_BASE_URL}/challenges`, {
          method: 'POST',
          headers: creatorHeaders,
          body: JSON.stringify(challenge),
        });

    // A re-run of the demo finds its challenge already created: a conflict is
    // not a failure, the attempt is started against the existing challenge.
    if (challengeResponse && !challengeResponse.ok && challengeResponse.status !== 409) {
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

    if (body.seed) {
      const seeded = await seedDemoAttemptWorkspace(attemptId, studentId);
      if (!seeded.ok) {
        res.status(502).json(seeded.error);
        return;
      }
    }

    res.status(201).json({ intentoId: attemptId, desafioId: challengeId, alumnoId: studentId });
  } catch (error) {
    res.status(502).json({
      message: 'The practical-challenge backend is not reachable',
      detail: String(error),
    });
  }
});

/**
 * Identity headers the mock uses to act as the owner of a demo attempt.
 * @param {string} studentId the attempt owner
 * @returns {Record<string, string>} the gateway identity headers
 */
function studentHeaders(studentId) {
  return {
    'Content-Type': 'application/json',
    'X-Principal-Type': 'user',
    'X-User-Id': studentId,
    'X-User-Roles': 'STUDENT',
  };
}

/**
 * Reads the editor files of a demo attempt.
 * @param {string} attemptId the attempt to read
 * @param {string} studentId the owner of the attempt
 * @returns {Promise<{ ok: true, files: object[] } | { ok: false, error: object }>}
 */
async function readDemoAttemptFiles(attemptId, studentId) {
  const response = await fetch(`${PRACTICAL_BASE_URL}/attempts/${attemptId}/workspace/files`, {
    headers: studentHeaders(studentId),
  });
  if (!response.ok) {
    return {
      ok: false,
      error: {
        message: 'Could not read the demo attempt workspace files',
        status: response.status,
        detail: await response.text(),
      },
    };
  }
  return { ok: true, files: await response.json() };
}

/**
 * Commits the given files on the attempt branch through the workspace sync
 * endpoint, so the IDE opens with the seeded content.
 * @param {string} attemptId the attempt to commit to
 * @param {string} studentId the owner of the attempt
 * @param {object[]} files the files to commit
 * @returns {Promise<{ ok: true } | { ok: false, error: object }>}
 */
async function syncDemoWorkspace(attemptId, studentId, files) {
  const response = await fetch(`${PRACTICAL_BASE_URL}/attempts/${attemptId}/workspace/sync`, {
    method: 'POST',
    headers: studentHeaders(studentId),
    body: JSON.stringify({ files }),
  });
  if (!response.ok) {
    return {
      ok: false,
      error: {
        message: 'Could not seed the demo attempt workspace',
        status: response.status,
        detail: await response.text(),
      },
    };
  }
  return { ok: true };
}

/**
 * Seeds a starter file into an empty demo attempt workspace, leaving the
 * attempt in progress so it can be edited and delivered from the IDE.
 * @param {string} attemptId the attempt to seed
 * @param {string} studentId the owner of the attempt
 * @returns {Promise<{ ok: true } | { ok: false, error: object }>}
 */
async function seedDemoAttemptWorkspace(attemptId, studentId) {
  const files = await readDemoAttemptFiles(attemptId, studentId);
  if (!files.ok) {
    return files;
  }
  if (files.files.length > 0) {
    return { ok: true };
  }
  return syncDemoWorkspace(attemptId, studentId, DEMO_SOLUTION_FILES);
}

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

/**
 * Copies the identity and content headers the mock forwards upstream.
 * @param {import('express').Request} req the incoming request
 * @returns {Record<string, string>} the headers to forward
 */
function forwardedHeaders(req) {
  const headers = {};
  for (const [name, value] of Object.entries(req.headers)) {
    const lower = name.toLowerCase();
    if (lower.startsWith('x-') || lower === 'content-type' || lower === 'accept') {
      headers[name] = value;
    }
  }
  return headers;
}

/**
 * Dev-only forwarding of the practical-challenge domain: attempts, challenges,
 * workspace files/sync/submit and the correction are served by the real
 * backend. Point the `/api/practical-challenge` proxy target at this mock
 * (port 8001) to use it, instead of the backend (port 8086).
 */
app.use('/api/practical-challenge', async (req, res) => {
  const headers = forwardedHeaders(req);
  const init = { method: req.method, headers };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = JSON.stringify(req.body ?? {});
  }
  try {
    const response = await fetch(`${BE_BASE_URL}${req.originalUrl}`, init);
    const contentType = response.headers.get('content-type') ?? 'application/json';
    res
      .status(response.status)
      .type(contentType)
      .send(await response.text());
  } catch (error) {
    res.status(502).json({
      message: 'The practical-challenge backend is not reachable',
      detail: String(error),
    });
  }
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
