import { join } from 'node:path';

import {
  FakeGitProfileBackend,
  cloneEditUrl,
  expect,
  gitProfileUrl,
  test,
} from './fixtures/git-credentials/git-profile.fixtures';

const VISUAL_DIR = '/home/kron/orca/artifacts/teacher-git-profile-frontend/visual';

test.describe('profile · My Git credentials (v1 contract fixtures)', () => {
  test('opens from the account menu, lists, filters, inspects and revokes selected', async ({
    page,
    backend,
  }) => {
    await page.setViewportSize({ width: 1919, height: 906 });
    await page.goto(`/o/${process.env['E2E_ORG_SLUG'] ?? 'tup'}/dashboard`);

    await page.getByRole('button', { name: /Menú de cuenta/ }).click();
    const menuItem = page.getByRole('link', { name: 'Mis credenciales de Git' });
    await expect(menuItem).toBeVisible();
    await menuItem.click();

    await expect(page).toHaveURL(new RegExp(`${gitProfileUrl}$`));
    await expect(
      page.getByRole('heading', { name: 'Mis credenciales de Git', level: 1 }),
    ).toBeVisible();
    await expect(page.locator('app-git-credential-item')).toHaveCount(6);
    await expect(page.getByText('Notebook personal').first()).toBeVisible();
    await expect(page.getByText('abcdef…')).toBeVisible();
    await expect(page.getByText('Identificador no disponible')).toBeVisible();
    await expect(page.getByText('Sin expiración').first()).toBeVisible();

    await page.screenshot({ path: join(VISUAL_DIR, 'profile-1919x906-light.png'), fullPage: true });

    await page.getByRole('button', { name: 'Lista' }).click();
    await expect(page.locator('app-git-credential-item')).toHaveCount(8);

    const search = page.getByLabel('Buscar credenciales');
    await search.fill('PC');
    await expect(page.locator('app-git-credential-item')).toHaveCount(1);
    await expect(page.getByText('PC escritorio').first()).toBeVisible();
    await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
    await expect(page.locator('app-git-credential-item')).toHaveCount(8);

    await page.getByRole('button', { name: 'Ver detalles' }).first().click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText('tests privados', { exact: false }).first()).toBeVisible();
    await expect(drawer.getByText('secreto no se muestra', { exact: false })).toBeVisible();
    await expect(drawer.locator('generic-code-block')).toHaveCount(0);
    await page.screenshot({ path: join(VISUAL_DIR, 'profile-detail-drawer.png'), fullPage: false });
    await page.keyboard.press('Escape');
    await expect(drawer).not.toBeVisible();

    await page.getByRole('checkbox', { name: 'Notebook personal' }).check({ force: true });
    await page.getByRole('checkbox', { name: 'Equipo 4' }).check({ force: true });
    await expect(page.getByText('2 seleccionadas')).toBeVisible();
    await page.getByRole('button', { name: 'Revocar seleccionadas' }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toBeVisible();
    await expect(
      confirm.getByText('Se revocarán las 2 credenciales seleccionadas actualmente.'),
    ).toBeVisible();
    const focused = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');
    expect(focused).toContain('Cancelar');
    await page.screenshot({
      path: join(VISUAL_DIR, 'profile-revoke-confirm.png'),
      fullPage: false,
    });
    await confirm.getByRole('button', { name: 'Revocar seleccionadas' }).click();

    await expect
      .poll(() => backend.writes.find(write => write.path.endsWith('/revocations'))?.body)
      .toEqual({
        scope: 'SELECTED',
        authorization_ids: [
          '11111111-1111-4111-8111-111111111111',
          '11111111-1111-4111-8111-111111111200',
        ],
      });
    await expect(page.getByText('Revocada').first()).toBeVisible();

    await page.screenshot({ path: join(VISUAL_DIR, 'profile-after-revoke.png'), fullPage: true });
  });

  test('creates, renames and deletes a group with destructive confirmation', async ({
    page,
    backend,
  }) => {
    await page.setViewportSize({ width: 1919, height: 906 });
    await page.goto(gitProfileUrl);
    await page.getByRole('tab', { name: 'Grupos' }).click();
    await expect(page.getByRole('heading', { name: 'Notebook' }).first()).toBeVisible();

    await page.getByRole('button', { name: 'Crear grupo' }).click();
    const create = page.getByRole('dialog');
    await create.getByLabel('Nombre del grupo').fill('Nuevo grupo');
    await create.getByRole('button', { name: 'Crear grupo' }).click();
    await expect
      .poll(
        () =>
          backend.writes.find(
            write => write.method === 'POST' && write.path.endsWith('/credential-groups'),
          )?.body,
      )
      .toEqual({ name: 'Nuevo grupo' });
    const groupSearch = page.getByLabel('Buscar grupos');
    await groupSearch.fill('Nuevo grupo');
    await expect(page.getByRole('heading', { name: 'Nuevo grupo' })).toBeVisible();

    await page.getByRole('button', { name: 'Renombrar' }).first().click();
    const rename = page.getByRole('dialog');
    await rename.getByLabel('Nombre del grupo').fill('Renombrado');
    await rename.getByRole('button', { name: 'Guardar' }).click();
    await expect
      .poll(
        () =>
          backend.writes.find(
            write => write.method === 'PATCH' && write.path.includes('/credential-groups/'),
          )?.body,
      )
      .toEqual({ name: 'Renombrado' });

    await page.getByLabel('Buscar grupos').fill('Escritorio');
    await expect(page.getByRole('heading', { name: 'Escritorio' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Eliminar grupo' }).first().click();
    const confirm = page.getByRole('alertdialog');
    await expect(
      confirm.getByText('El grupo se eliminará y el historial se conserva.', { exact: false }),
    ).toBeVisible();
    await page.screenshot({
      path: join(VISUAL_DIR, 'profile-group-delete-confirm.png'),
      fullPage: false,
    });
    await confirm.getByRole('button', { name: 'Eliminar grupo' }).click();
    await expect
      .poll(() =>
        backend.writes.some(
          write => write.method === 'DELETE' && write.path.includes('/credential-groups/'),
        ),
      )
      .toBe(true);
  });

  test('filters the paginated history and localizes unknown outcomes', async ({
    page,
    backend,
  }) => {
    await page.setViewportSize({ width: 1919, height: 906 });
    await page.goto(gitProfileUrl);
    await page.getByRole('tab', { name: 'Historial' }).click();

    await expect(
      page.locator('app-git-activity-list').getByText('Push al repositorio').first(),
    ).toBeVisible();
    await expect(
      page.locator('app-git-activity-list').getByText('Rechazado').first(),
    ).toBeVisible();
    await expect(
      page.locator('app-git-activity-list').getByText('Fallo técnico').first(),
    ).toBeVisible();
    await expect(
      page.locator('app-git-activity-list').getByText('Lectura del repositorio').first(),
    ).toBeVisible();
    await expect(
      page.locator('app-git-activity-list').getByText('Acción desconocida').first(),
    ).toBeVisible();
    await expect(
      page.locator('app-git-activity-list').getByText('Sin resultado confirmado').first(),
    ).toBeVisible();

    await page.getByRole('combobox', { name: 'Acción' }).selectOption('GIT_WRITE');
    await expect(page.locator('app-git-activity-list li.activity')).toHaveCount(1);
    await expect(
      page.locator('app-git-activity-list').getByText('Push al repositorio').first(),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
    await expect(page.locator('app-git-activity-list li.activity')).toHaveCount(4);

    await page.screenshot({
      path: join(VISUAL_DIR, 'profile-history-1919x906.png'),
      fullPage: true,
    });
  });

  test('keyboard, dark theme, reduced motion and reflow evidence', async ({ page, backend }) => {
    await page.setViewportSize({ width: 1919, height: 906 });
    await page.goto(gitProfileUrl);
    await expect(
      page.getByRole('heading', { name: 'Mis credenciales de Git', level: 1 }),
    ).toBeVisible();

    await page.screenshot({
      path: join(VISUAL_DIR, 'profile-1919x906-light-2.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: join(VISUAL_DIR, 'profile-1280x800.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: join(VISUAL_DIR, 'profile-390x844.png'), fullPage: true });
    await page.evaluate(() => {
      document.documentElement.style.zoom = '2';
    });
    await page.screenshot({ path: join(VISUAL_DIR, 'profile-200pct-zoom.png'), fullPage: true });
    await page.evaluate(() => {
      document.documentElement.style.zoom = '';
    });
    await page.setViewportSize({ width: 1919, height: 906 });

    await page.getByRole('button', { name: /Menú de cuenta/ }).click();
    await page.getByRole('button', { name: 'Oscuro' }).first().click();
    await page.screenshot({ path: join(VISUAL_DIR, 'profile-1919x906-dark.png'), fullPage: true });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.getByRole('button', { name: 'Ver detalles' }).first()).toBeVisible();

    await page.getByRole('button', { name: 'Ver detalles' }).first().focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver detalles' }).first()).toBeFocused();

    await page.getByRole('button', { name: 'Revocar todas mis credenciales' }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toBeVisible();
    const focused = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');
    expect(focused).toContain('Cancelar');
    await page.keyboard.press('Escape');
    await expect(confirm).not.toBeVisible();
    await page.screenshot({
      path: join(VISUAL_DIR, 'profile-dark-reduced-motion.png'),
      fullPage: true,
    });
  });

  test('the edit page Clonar drawer creates a group and sends the exact v1 request', async ({
    page,
    backend,
  }) => {
    const editor = new FakeGitProfileBackend();
    await editor.installEditor(page);
    await page.setViewportSize({ width: 1919, height: 906 });
    await page.goto(cloneEditUrl);

    const cloneButton = page.getByRole('button', { name: 'Clonar', exact: true });
    await expect(cloneButton).toBeVisible({ timeout: 90_000 });
    await cloneButton.click();

    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await drawer.getByRole('textbox', { name: 'Nombre del dispositivo' }).fill('Notebook E2E');
    await drawer.getByRole('button', { name: 'Solo lectura' }).click();

    await drawer.getByRole('button', { name: 'Crear grupo' }).click();
    await drawer.getByRole('textbox', { name: 'Nombre del grupo' }).fill('Grupo E2E');
    await drawer.getByRole('button', { name: 'Crear grupo' }).last().click();

    await expect
      .poll(
        () =>
          editor.writes.find(
            write => write.method === 'POST' && write.path.endsWith('/credential-groups'),
          )?.body,
      )
      .toEqual({ name: 'Grupo E2E' });

    await drawer.getByRole('combobox', { name: 'Vencimiento' }).selectOption('custom');
    const date = drawer.getByRole('textbox', { name: 'Fecha' });
    await date.fill('20/12/2099');
    await expect(date).toHaveValue('20/12/2099');

    await drawer.getByRole('button', { name: 'Generar comando' }).click();

    await expect
      .poll(
        () =>
          editor.writes.find(
            write => write.method === 'POST' && write.path.endsWith('/git-local/authorizations'),
          )?.body,
      )
      .toEqual({
        device_label: 'Notebook E2E',
        group_id: editor.groups.at(-1)?.group_id,
        access_mode: 'READ_ONLY',
        expiration: {
          mode: 'DATE',
          expires_on: '2099-12-20',
          time_zone: expect.any(String),
        },
      });

    await expect(drawer.getByText('short windows')).toBeVisible();
    await page.screenshot({ path: join(VISUAL_DIR, 'clone-drawer-1919x906.png'), fullPage: false });
  });
});
