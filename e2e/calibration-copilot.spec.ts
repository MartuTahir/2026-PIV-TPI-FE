import { expect, test } from '@playwright/test';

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

  // Teacher session: the mock's 2FA flow, on the page's own cookie jar.
  const login = await page
    .context()
    .request.post(`${authMockBaseUrl}/api/users/public/auth/login`, {
      data: { email: 'profesor@utn.edu.ar', password: 'profesor123' },
    });
  expect(login.ok()).toBe(true);
  const challenge = (await login.json()) as { challengeId: string };
  const verify = await page
    .context()
    .request.post(`${authMockBaseUrl}/api/users/public/auth/2fa/verify`, {
      data: { challengeId: challenge.challengeId, code: '000000' },
    });
  expect(verify.ok()).toBe(true);

  // Start from no open session, so the page creates a fresh one.
  const apiBase = `${authMockBaseUrl}/api/llm/courses/${COURSE}/calibration-copilot`;
  const active = await page.context().request.get(`${apiBase}/sessions/active`);
  if (active.ok()) {
    const session = (await active.json()) as { id: string };
    await page.context().request.delete(`${apiBase}/sessions/${session.id}`);
  }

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
  const last = await page.context().request.get(`${apiBase}/sessions/active`);
  if (last.ok()) {
    const session = (await last.json()) as { id: string };
    await page.context().request.delete(`${apiBase}/sessions/${session.id}`);
  }
});
