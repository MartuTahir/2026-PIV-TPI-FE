import { expect, test, type Page } from '@playwright/test';

/**
 * ARCO flow against the privacy mock of `mock-server/` (npm run mock:auth + npm run dev).
 * Strong confirmation in the mock: the account password plus the fixed code 000000.
 */
const mockUrl = process.env['E2E_AUTH_MOCK_URL'] ?? 'http://localhost:8001';
const slug = process.env['E2E_ORG_SLUG'] ?? 'tup';

/**
 * The other micros are not part of this flow and answer 401 without the gateway, which makes the app
 * end the session: they are stubbed empty so only the privacy mock is exercised.
 */
async function stubOtherServices(page: Page): Promise<void> {
  await page.route(
    url => url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/users/'),
    route =>
      route.request().url().includes('/stream')
        ? route.fulfill({ status: 200, contentType: 'text/event-stream', body: '' })
        : route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: '{"content":[],"items":[],"count":0,"unread_count":0}',
          }),
  );
}

/** Signs in and lands on `target`: the login honours `returnUrl`, and a full reload would end the mock session. */
async function signIn(page: Page, email: string, password: string, target: string): Promise<void> {
  await stubOtherServices(page);
  await page.goto(`/o/${slug}/login?returnUrl=${encodeURIComponent(target)}`);
  await page.getByLabel('Mail institucional').fill(email);
  await page.locator('input[type=password]').fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.getByLabel('Dígito 1 de 6').click();
  await expect(page.getByLabel('Dígito 1 de 6')).toBeFocused();
  await page.keyboard.type('000000');
  // The mock sometimes drops the first code of a long suite: type it once more if it is still asked.
  const landed = new RegExp(target.split('?')[0]);
  try {
    await expect(page).toHaveURL(landed, { timeout: 15_000 });
  } catch {
    await page.getByLabel('Dígito 1 de 6').click();
    await page.keyboard.type('000000');
    await expect(page).toHaveURL(landed, { timeout: 30_000 });
  }
}

/** Fills the double confirmation of the open dialog and sends it. */
async function confirmDialog(page: Page, password: string, typedScope?: string): Promise<void> {
  const dialog = page.getByRole('dialog').last();
  await dialog.getByLabel('Tu contraseña').fill(password);
  // Step 1: the password asks for the code; step 2 takes the code (the mock accepts 000000).
  await dialog.getByRole('button', { name: 'Enviar código' }).click();
  await expect(dialog.getByLabel('Dígito 1 de 6')).toBeVisible();
  await dialog.getByLabel('Dígito 1 de 6').click();
  await page.keyboard.type('000000');
  if (typedScope) await dialog.getByLabel(/Para seguir, escribí/).fill(typedScope);
  await dialog.getByRole('button').last().click();
}

// The texts are asserted in Spanish: the browser must ask for it.
test.use({ locale: 'es-AR' });

test.beforeEach(async ({ request }) => {
  await request.post(`${mockUrl}/api/users/__mock/privacy/reset`);
});

test('a student asks for access to their data and sees it in their requests', async ({ page }) => {
  await signIn(page, 'alumno@frc.utn.edu.ar', 'alumno123', `/o/${slug}/profile?tab=privacy`);

  await expect(page.getByRole('tab', { name: 'Mis datos y privacidad' })).toBeVisible();

  // The legend of the institution, with the database not registered.
  await expect(page.getByText('Base no inscripta en el Registro de la AAIP')).toBeVisible();

  // The seeded student already has an open erasure: one open request per type.
  await expect(page.getByRole('radio', { name: /Borrar mis datos/ })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await page.getByText('Ver mis datos', { exact: true }).click();
  await page.getByRole('checkbox', { name: /recibiré una copia/ }).check({ force: true });
  await page.getByRole('button', { name: 'Revisar y enviar' }).click();
  await confirmDialog(page, 'alumno123');

  await expect(page.getByText('Recibimos tu pedido')).toBeVisible();
  await expect(
    page.getByRole('table', { name: 'Mis solicitudes de datos personales' }),
  ).toContainText('Recibida');
});

test('an admin decides, executes and follows an erasure to the audit trail', async ({ page }) => {
  await signIn(page, 'admin@utn.edu.ar', 'admin123', `/o/${slug}/admin/privacy`);

  // Inbox: the overdue request keeps its alarm and the semaphore has text, not only color.
  await expect(page.getByText('Vencida hace').first()).toBeVisible();

  // req-5 (an erasure already in review).
  await page
    .getByRole('row', { name: /DR-2026-000105/ })
    .getByRole('button', { name: 'Abrir' })
    .click();
  const drawer = page.getByRole('dialog').first();
  await drawer.getByRole('tab', { name: 'Decisión' }).click();
  await drawer.getByText('Aprobar', { exact: true }).first().click();
  await drawer.getByRole('button', { name: 'Registrar decisión' }).click();
  await confirmDialog(page, 'admin123');
  await expect(drawer.getByText(/Decisión tomada: Aprobar/)).toBeVisible();

  // Executing is irreversible: it asks to type the request number.
  await drawer.getByRole('tab', { name: 'Ejecución' }).click();
  await drawer.getByRole('button', { name: 'Ejecutar' }).click();
  await confirmDialog(page, 'admin123', 'DR-2026-000105');

  // State by service: one error, one unclassified datum and one hold.
  const table = drawer.getByRole('table', { name: 'Estado por servicio' });
  await expect(table).toContainText('Con error');
  await expect(table).toContainText('Parcial');
  await expect(table).toContainText('Frenado por una retención');

  // The execution is sent again as a whole, not row by row.
  await drawer.getByRole('button', { name: 'Reenviar' }).click();
  await confirmDialog(page, 'admin123');
  await expect(table.getByRole('row', { name: /Comunidad/ })).toContainText('Hecho');
  await drawer.getByRole('button', { name: 'Cerrar' }).first().click();

  // The audit trail has the execution and the chain is intact.
  await page.getByRole('tab', { name: 'Auditoría' }).click();
  await expect(page.getByText(/Registro íntegro/)).toBeVisible();
  await expect(page.getByText('Borrado ejecutado').first()).toBeVisible();
});

test('a wrong confirmation is told inside the dialog and nothing changes', async ({ page }) => {
  await signIn(page, 'admin@utn.edu.ar', 'admin123', `/o/${slug}/admin/privacy`);
  await page
    .getByRole('row', { name: /DR-2026-000101/ })
    .getByRole('button', { name: 'Abrir' })
    .click();
  const drawer = page.getByRole('dialog').first();
  await drawer.getByRole('tab', { name: 'Decisión' }).click();
  await drawer.getByRole('button', { name: 'Verificar identidad' }).click();
  // A wrong password is told at step 1, before any code is asked for.
  const dialog = page.getByRole('dialog').last();
  await dialog.getByLabel('Tu contraseña').fill('wrong-password');
  await dialog.getByRole('button', { name: 'Enviar código' }).click();
  await expect(dialog.getByText('La contraseña no es correcta.')).toBeVisible();
  // A wrong code is told at step 2.
  await dialog.getByLabel('Tu contraseña').fill('admin123');
  await dialog.getByRole('button', { name: 'Enviar código' }).click();
  await expect(dialog.getByLabel('Dígito 1 de 6')).toBeVisible();
  await dialog.getByLabel('Dígito 1 de 6').click();
  await page.keyboard.type('111111');
  await dialog.getByRole('button').last().click();
  await expect(dialog.getByText(/No pudimos confirmar que sos vos/)).toBeVisible();
});

test('an admin places a hold that stays being placed and carries out a ready batch', async ({
  page,
}) => {
  await signIn(page, 'admin@utn.edu.ar', 'admin123', `/o/${slug}/admin/privacy`);

  await page.getByRole('tab', { name: 'Retenciones' }).click();
  // The person is found by name, never typed as an id.
  await page.getByRole('combobox', { name: 'Persona' }).click();
  await page.keyboard.type('alumno');
  await page.getByRole('option', { name: /Alumno Demo/ }).click();
  await page.getByLabel('Motivo', { exact: true }).selectOption({ label: 'Reclamo' });
  await page.getByRole('button', { name: 'Poner una retención' }).click();
  await confirmDialog(page, 'admin123');
  // Not active yet: it waits for the acknowledgement of the services.
  await expect(page.getByRole('row', { name: /Reclamo/ }).first()).toContainText(/Poniéndose/);

  await page.getByRole('tab', { name: 'Lotes' }).click();
  const row = page.getByRole('row', { name: /LOT-2026-000001/ });
  await row.getByRole('button', { name: 'Ejecutar' }).click();
  // The batch number is typed to carry it out.
  await confirmDialog(page, 'admin123', 'LOT-2026-000001');
  await expect(row).toContainText('Ejecutado');
});

test('a student attaches the proof of a correction', async ({ page }) => {
  await signIn(page, 'alumno@frc.utn.edu.ar', 'alumno123', `/o/${slug}/profile?tab=privacy`);
  await page.getByText('Corregir un dato', { exact: true }).click();
  await page.getByLabel(/Qué dato querés corregir/).selectOption({ index: 1 });
  await page.getByLabel(/Cuál es el dato correcto/).fill('Ana María');
  // A text file is refused before it travels; a PDF is uploaded and shown back.
  const picker = page.locator('app-evidence-upload input[type=file]');
  await picker.setInputFiles({
    name: 'nota.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('x'),
  });
  await expect(page.getByText('Solo se aceptan archivos PDF, JPG o PNG.')).toBeVisible();
  await picker.setInputFiles({
    name: 'dni.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 dni'),
  });
  await expect(page.getByText('dni.pdf')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Quitar' })).toBeVisible();
});

test('an admin edits a term, is told why it cannot be saved yet, and saves the draft', async ({
  page,
}) => {
  await signIn(page, 'admin@utn.edu.ar', 'admin123', `/o/${slug}/admin/privacy`);
  await page.getByRole('tab', { name: 'Plazos', exact: true }).click();
  const save = page.getByRole('button', { name: 'Guardar borrador' });
  await expect(save).toBeDisabled();
  await expect(page.getByText('Cambiá algún plazo para poder guardar.')).toBeVisible();

  // A longer term than the one in force needs a justification, and the screen says so.
  await page.getByRole('spinbutton', { name: /Historial de ingresos/ }).fill('200');
  await expect(page.getByText(/Escribí la justificación: alargaste un plazo/)).toBeVisible();
  await expect(save).toBeDisabled();

  await page
    .getByLabel(/Motivo del cambio/)
    .first()
    .fill('La auditoría pide conservar los ingresos más tiempo.');
  await expect(save).toBeEnabled();
  await save.click();
  await confirmDialog(page, 'admin123');
  await expect(page.getByText('Borrador · v4')).toBeVisible();
});
