import { expect, type Page, test } from '@playwright/test';

/**
 * The calibration hub against the calibration mock (`mock:calibration`): the course offers the
 * platform assistant and no longer the AI of the organization; the platform keeps the AI of the
 * organization and has no assistant card. See the copilot README of this folder to start the mocks.
 */

// The app opens in the browser language; the cards are checked in Spanish.
test.use({ locale: 'es-AR' });

const authMockBaseUrl = process.env['E2E_AUTH_MOCK_URL'] ?? 'http://127.0.0.1:8001';
const COURSE_HUB = '/courses/calibration-demo/ai-consumption/calibration';
const PLATFORM_HUB = '/admin/llm/golden-set';
const ASSISTANT = 'Calibrar con el asistente de la plataforma';
const ORGANIZATION_AI = 'Con IA de la organización';

/** Signs in through the mock's 2FA flow, on the page's own cookie jar. */
async function signIn(page: Page, email: string, password: string): Promise<void> {
  const request = page.context().request;
  const login = await request.post(`${authMockBaseUrl}/api/users/public/auth/login`, {
    data: { email, password },
  });
  expect(login.ok()).toBe(true);
  const challenge = (await login.json()) as { challengeId: string };
  const verify = await request.post(`${authMockBaseUrl}/api/users/public/auth/2fa/verify`, {
    data: { challengeId: challenge.challengeId, code: '000000' },
  });
  expect(verify.ok()).toBe(true);
}

test('the course hub offers the platform assistant, and it opens the guide', async ({ page }) => {
  await signIn(page, 'profesor@utn.edu.ar', 'profesor123');
  await page.goto(COURSE_HUB);

  await expect(page.locator('.option-title', { hasText: ASSISTANT })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.locator('.option-title', { hasText: ORGANIZATION_AI })).toHaveCount(0);

  await page.getByRole('button', { name: `Empezar: ${ASSISTANT.toLowerCase()}` }).click();
  await expect(page).toHaveURL(/\/ai-consumption\/calibration\/assistant$/);
  await expect(page.getByRole('heading', { name: 'Asistente de calibración' })).toBeVisible();
});

test('the platform hub keeps the AI of the organization and has no assistant card', async ({
  page,
}) => {
  await signIn(page, 'admin@utn.edu.ar', 'admin123');
  await page.goto(PLATFORM_HUB);

  await expect(page.locator('.option-title', { hasText: ORGANIZATION_AI })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.locator('.option-title', { hasText: ASSISTANT })).toHaveCount(0);
});
