import { expect, type Page, test } from '@playwright/test';

/**
 * The calibration copilot against the calibration mock (`mock:calibration`): the teacher opens the
 * assistant page, sends a message, sees the answer and its quick option, and a message containing
 * `#fallar` ends in the provider failure notice. No console errors on the way.
 */

// The app opens in the browser language; the copilot's texts are checked in Spanish.
test.use({ locale: 'es-AR' });

const authMockBaseUrl = process.env['E2E_AUTH_MOCK_URL'] ?? 'http://127.0.0.1:8001';
const COURSE = 'calibration-demo';
const PAGE = `/courses/${COURSE}/ai-consumption/calibration/assistant`;

/** Teacher session: the mock's 2FA flow, on the page's own cookie jar. */
async function loginAsTeacher(
  page: Page,
  account: { email: string; password: string } = {
    email: 'profesor@utn.edu.ar',
    password: 'profesor123',
  },
): Promise<void> {
  const login = await page
    .context()
    .request.post(`${authMockBaseUrl}/api/users/public/auth/login`, {
      data: account,
    });
  expect(login.ok()).toBe(true);
  const challenge = (await login.json()) as { challengeId: string };
  const verify = await page
    .context()
    .request.post(`${authMockBaseUrl}/api/users/public/auth/2fa/verify`, {
      data: { challengeId: challenge.challengeId, code: '000000' },
    });
  expect(verify.ok()).toBe(true);
}

const API_BASE = `${authMockBaseUrl}/api/llm/courses/${COURSE}/calibration-copilot`;

/** Deletes the open copilot session of the course, if any, so every run starts from nothing. */
async function closeOpenSession(page: Page): Promise<void> {
  const active = await page.context().request.get(`${API_BASE}/sessions/active`);
  if (active.ok()) {
    const session = (await active.json()) as { id: string };
    await page.context().request.delete(`${API_BASE}/sessions/${session.id}`);
  }
}

interface SeededSession {
  id: string;
  revision: number;
}

/**
 * Brings a fresh session to the last task through the copilot's own API, the way the guide would:
 * scope, three dimensions with their grades, no skills, three conversations confirmed and
 * rehearsed. Each write carries the revision the previous answer gave.
 */
async function seedSessionAtSummary(page: Page): Promise<string> {
  const request = page.context().request;
  const created = await request.post(`${API_BASE}/sessions`, { data: { challenge_id: null } });
  expect(created.ok()).toBe(true);
  let session = (await created.json()) as SeededSession;
  const write = async (path: string, data: Record<string, unknown>, key?: string) => {
    const response = await request.fetch(`${API_BASE}/sessions/${session.id}${path}`, {
      method: path.endsWith('/draft') ? 'PATCH' : 'POST',
      headers: key ? { 'Idempotency-Key': key } : {},
      data: { revision: session.revision, ...data },
    });
    expect(response.ok(), `${path}: ${response.status()}`).toBe(true);
    return (await response.json()) as SeededSession & { id: string };
  };
  const settle = async (turn: { id: string }) => {
    for (let i = 0; i < 40; i += 1) {
      const read = await request.get(`${API_BASE}/sessions/${session.id}/turns/${turn.id}`);
      const view = (await read.json()) as { status: string };
      if (view.status === 'SUCCEEDED') break;
      await page.waitForTimeout(250);
    }
    const reread = await request.get(`${API_BASE}/sessions/${session.id}`);
    session = (await reread.json()) as SeededSession;
  };
  const dimensions = [
    ['autonomia', 'Autonomía', 30],
    ['claridad', 'Claridad', 40],
    ['correccion', 'Corrección', 30],
  ] as const;
  const patch: Record<string, unknown>[] = [{ op: 'set_scope', kind: 'COURSE', own_rubric: false }];
  for (const [key, name, weight] of dimensions) {
    patch.push({
      op: 'upsert_dimension',
      key,
      name,
      weight,
      description: `${name}: se observa en cómo la persona resuelve y explica cada paso.`,
    });
    patch.push({
      op: 'set_levels',
      key,
      low: { behavior: 'Casi no lo logra.', example: 'Pide que se lo resuelvan.' },
      medium: { behavior: 'Lo logra con ayuda.', example: 'Avanza si le dan una pista.' },
      high: { behavior: 'Lo logra solo.', example: 'Explica su razonamiento.' },
    });
  }
  patch.push({ op: 'set_skills_decision', use_skills: false });
  session = await write('/draft', { patch }, 'e2e-seed-draft');
  for (const stage of ['FOCUS', 'CRITERIA', 'SKILLS', 'CASES']) {
    session = await write('/stage', { stage });
  }
  const generated = await request.fetch(`${API_BASE}/sessions/${session.id}/cases:generate`, {
    method: 'POST',
    data: {
      revision: session.revision,
      cases: [
        { targets: { claridad: 70 } },
        { targets: { claridad: 60 } },
        { targets: { claridad: 50 } },
      ],
    },
  });
  expect(generated.status()).toBe(202);
  await settle((await generated.json()) as { id: string });
  session = await write(
    '/draft',
    { patch: [0, 1, 2].map(index => ({ op: 'confirm_case_notes', case: index })) },
    'e2e-seed-confirm',
  );
  session = await write('/stage', { stage: 'REHEARSAL' });
  const rehearsed = await request.fetch(`${API_BASE}/sessions/${session.id}/cases:rehearse`, {
    method: 'POST',
    data: { revision: session.revision },
  });
  expect(rehearsed.status()).toBe(202);
  await settle((await rehearsed.json()) as { id: string });
  session = await write('/stage', { stage: 'SUMMARY' });
  return session.id;
}

test('the copilot answers, offers quick options, and shows the provider failure', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on('console', message => {
    const text = message.text();
    // Unrelated backend routes the mock does not serve (notifications, system settings, capabilities)
    // log their own failures; only the copilot's requests and the page's errors count here.
    const unrelated =
      text.includes('Failed to load resource') ||
      text.includes('[HTTP]') ||
      text.includes('/api/notifications/');
    if (message.type() === 'error' && !unrelated) consoleErrors.push(text);
  });
  page.on('pageerror', error => consoleErrors.push(String(error)));

  await loginAsTeacher(page);

  // Start from no open session, so the page creates a fresh one.
  await closeOpenSession(page);

  await page.goto(PAGE);
  await expect(page.getByRole('heading', { name: 'Asistente de calibración' })).toBeVisible();

  const composer = page.getByPlaceholder('Escribí lo que quieras evaluar');
  await composer.fill('Quiero calibrar el curso completo');
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();

  // The answer comes in the chat, with its quick options above the composer.
  await expect(page.locator('.assistant-chat-text', { hasText: 'Vamos a calibrar' })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole('button', { name: 'Usar la del curso' })).toBeVisible();

  // Scope is done: move to the focus task, where the assistant proposes the dimensions.
  const next = page.getByRole('button', { name: 'Continuar', exact: true });
  await expect(next).toBeEnabled();
  await next.click();
  await composer.fill('Proponé las dimensiones');
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(page.getByText('Propongo Autonomía, Claridad y Corrección').first()).toBeVisible({
    timeout: 60_000,
  });

  // Criteria task: the assistant writes a criterion and its three grades for each dimension.
  await expect(next).toBeEnabled();
  await next.click();
  await composer.fill('Proponé vos los criterios');
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(page.getByText('Escribí un criterio por dimensión').first()).toBeVisible({
    timeout: 60_000,
  });

  // Criteria: each dimension folds its three grades, shown with their behavior and no anchors or points.
  const fold = page.getByRole('button', { name: /^Notas de/ }).first();
  await expect(fold).toBeVisible();
  await fold.click();
  const levels = page.locator('.levels').first();
  await expect(levels.getByText('Nota baja', { exact: true })).toBeVisible();
  await expect(levels.getByText('Nota media', { exact: true })).toBeVisible();
  await expect(levels.getByText('Nota alta', { exact: true })).toBeVisible();
  for (const forbidden of ['25', '60', '90', 'ancla']) {
    await expect(levels).not.toContainText(forbidden);
  }
  await fold.click();
  await expect(page.locator('.levels')).toHaveCount(0);

  // A message the mock fails on: the failure is told once, under the chat, with a retry.
  await composer.fill('#fallar');
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(
    page
      .locator('.callout, [role="alert"], generic-callout', { hasText: 'No pude responder ahora' })
      .first(),
  ).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();

  // No errors in the console on the way (the page's own failures are shown, not logged).
  expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);

  // Leave no session behind for the next run.
  await closeOpenSession(page);
});

test('the summary asks to review the far rehearsals, and the handoff opens the review by cards', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on('console', message => {
    const text = message.text();
    const unrelated =
      text.includes('Failed to load resource') ||
      text.includes('[HTTP]') ||
      text.includes('/api/notifications/') ||
      text.includes('Transition was skipped');
    if (message.type() === 'error' && !unrelated) consoleErrors.push(text);
  });
  // The browser reports a skipped view transition when a route change replaces another one (also
  // as a console error above); it is not a failure of the page.
  page.on('pageerror', error => {
    if (!String(error).includes('Transition was skipped')) consoleErrors.push(String(error));
  });

  await loginAsTeacher(page);
  await closeOpenSession(page);
  await seedSessionAtSummary(page);

  await page.goto(PAGE);
  // The second conversation was rehearsed far from its target: the summary says so by its name.
  await expect(page.getByText('Aprobar resumen', { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/revisalas antes de la entrega: Caso 2/)).toBeVisible();

  const handoff = page.getByRole('button', { name: 'Ir a la revisión final' });
  await expect(handoff).toBeDisabled();
  await page.getByRole('button', { name: 'Aprobar resumen', exact: true }).click();
  await expect(handoff).toBeEnabled();
  await handoff.click();

  // The review by cards of the draft the handoff made.
  await expect(page).toHaveURL(
    /\/ai-consumption\/calibration\/review\/30000000-0000-4000-8000-0000000000c1$/,
  );
  await expect(page.getByRole('heading', { name: 'Revisá el borrador' })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByText('Casos (3)')).toBeVisible();
  // The cases made by the copilot come from the target, and the far rehearsal is flagged.
  await expect(page.getByText('Objetivo del caso').first()).toBeVisible();
  await expect(page.getByText('Para revisar').first()).toBeVisible();

  expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
  await closeOpenSession(page);
});
