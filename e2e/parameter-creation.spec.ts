import { expect, test } from '@playwright/test';

// Synthetic COURSE capabilities exercise the course-parameter catalog and supplied metadata.
// The production T10 rules are SYSTEM capabilities, created from system settings instead.
// This fixture checks the UI flow, not the published Roadmap parameter contract.
const roadmapCapability = {
  param_key: 't10.rules.max_depth',
  name: 'Profundidad máxima de reglas',
  description: 'Máximo de grupos anidados al guardar una regla; no modifica reglas ya guardadas.',
  parameter_type: 'COURSE',
  value_type: 'INTEGER',
  default_value: 5,
  validation_rules: { min: 1, max: 20 },
  readiness: 'READY',
  status: 'OFFERED',
  drift: false,
} as const;

const roadmapBatchSizeCapability = {
  param_key: 't10.mandatory_availability.batch_size',
  name: 'Tamaño del lote de disponibilidad',
  description:
    'Matrículas por página del recálculo; los cambios se aplican en la siguiente ejecución.',
  parameter_type: 'COURSE',
  value_type: 'INTEGER',
  default_value: 200,
  validation_rules: { min: 1, max: 1000 },
  readiness: 'READY',
  status: 'OFFERED',
  drift: false,
} as const;

test('creates a catalog-backed parameter and keeps its canonical metadata', async ({ page }) => {
  let created: Record<string, unknown> | undefined;
  await page.route('**/api/backoffice/parameters/capabilities?owner=*', async route => {
    const owner = new URL(route.request().url()).searchParams.get('owner');
    await route.fulfill({
      json: {
        owner_microservice: owner,
        catalog_version: 1,
        parameters: owner === 'T10_ROADMAP' ? [roadmapCapability, roadmapBatchSizeCapability] : [],
        rejected: [],
      },
    });
  });
  await page.route('**/api/backoffice/parameters', async route => {
    if (route.request().method() === 'POST') {
      created = route.request().postDataJSON();
      await route.fulfill({
        status: 201,
        json: { ...created, created_at: '2026-10-25T12:00:00Z' },
      });
      return;
    }
    await route.fulfill({
      json: created
        ? [
            {
              key: created['param_key'],
              name: created['name'],
              description: created['description'],
              value: created['default_value'],
              default_value: created['default_value'],
              version: 1,
              status: 'CONFIRMED',
              value_type: created['value_type'],
              owner_microservice: created['owner_microservice'],
              dynamic: true,
            },
          ]
        : [],
    });
  });

  const login = await page.request.post('/api/users/public/auth/login', {
    data: { email: 'admin@utn.edu.ar', password: 'admin123' },
  });
  expect(login.ok()).toBeTruthy();
  const challenge = await login.json();
  expect(challenge.challengeId, JSON.stringify(challenge)).toBeTruthy();
  const verified = await page.request.post('/api/users/public/auth/2fa/verify', {
    data: { challengeId: challenge.challengeId, code: '000000' },
  });
  expect(verified.ok(), await verified.text()).toBeTruthy();

  await page.goto('/admin/parameters');
  await page
    .getByRole('button', { name: /Crear parámetro/i })
    .first()
    .click();

  await page.getByRole('combobox', { name: 'Área de la plataforma' }).selectOption('T02_COURSES');
  await expect(page.getByText('Esta área no ofrece ajustes disponibles')).toBeVisible();

  await page.getByRole('combobox', { name: 'Área de la plataforma' }).selectOption('T10_ROADMAP');
  const capabilityPicker = page.getByRole('combobox', { name: 'Ajuste disponible' });
  await capabilityPicker.fill('Profundidad máxima');
  await expect(page.getByRole('option', { name: /Profundidad máxima de reglas/ })).toBeVisible();
  await capabilityPicker.press('ArrowDown');
  await capabilityPicker.press('Enter');

  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByText('t10.rules.max_depth')).toBeVisible();
  await expect(page.locator('generic-data-list')).toBeVisible();
  await expect(page.locator('.rules-fieldset')).toHaveCount(0);
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.screenshot({ path: 'test-results/parameter-create-drawer-desktop.png' });
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.getByRole('spinbutton', { name: 'Valor inicial por defecto' })).toBeVisible();
  await page.screenshot({ path: 'test-results/parameter-create-drawer-mobile.png' });
  await page.getByRole('spinbutton', { name: 'Valor inicial por defecto' }).fill('7');
  await page.getByRole('button', { name: 'Crear parámetro' }).last().click();

  await expect
    .poll(() => created)
    .toEqual({
      param_key: roadmapCapability.param_key,
      name: roadmapCapability.name,
      description: roadmapCapability.description,
      owner_microservice: 'T10_ROADMAP',
      parameter_type: roadmapCapability.parameter_type,
      value_type: roadmapCapability.value_type,
      default_value: 7,
      validation_rules: roadmapCapability.validation_rules,
    });
  await expect(page.getByText(roadmapCapability.name).first()).toBeVisible();
});
