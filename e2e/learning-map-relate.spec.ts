import {
  card,
  centreOf,
  clickablePointOnEdge,
  expect,
  footerStatus,
  handleOf,
  inspector,
  openLearningMap,
  settledBox,
  test,
  TEST_TIMEOUT,
} from './roadmap-teacher.fixtures';
import type { Page } from '@playwright/test';

/**
 * Drags a relation from a card's handle with real mouse events (Pointer Events with capture on the
 * viewport, as the canvas implements it) and drops it at `drop`, a point in page coordinates or the
 * card of a node. The target box is read again after the press, since starting a drag may move the
 * camera, and the pointer travels in small steps so every move is hit-tested.
 */
async function dragRelation(
  page: Page,
  sourceId: string,
  drop: { nodeId: string } | { x: number; y: number },
): Promise<void> {
  const handle = handleOf(page, sourceId);
  const start = centreOf(await settledBox(handle));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  const end = 'nodeId' in drop ? centreOf(await settledBox(card(page, drop.nodeId))) : drop;
  // Leave the source first, then glide onto the target.
  await page.mouse.move(start.x + 24, start.y + 8, { steps: 4 });
  await page.mouse.move(end.x, end.y, { steps: 16 });
}

/**
 * «Relacionar» mode of the learning map: relations drawn by dragging from one card to another.
 *
 * Source: docs/roadmap/learning-map-editor.md, «Relate mode» and «Casos borde». The docs list the
 * drag in a real browser as the check still missing: jsdom specs fake `PointerEvent` and the
 * viewport size, so only Chromium proves pointer capture, world hit-testing and the drop anchor.
 */
test.describe('learning map: relate mode', () => {
  test.describe.configure({ timeout: TEST_TIMEOUT });
  test.use({ viewport: { width: 1600, height: 1000 } });

  test.beforeEach(async ({ page, backend }) => {
    void backend;
    await openLearningMap(page);
    await page.getByRole('button', { name: 'Relacionar', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Relacionar', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('[data-handle]')).toHaveCount(7);
  });

  /*
   * Flow: a pointer drag from «Listas» to «Diccionarios», then «Requiere» in the quick picker,
   * drafts «Listas» as a prerequisite of «Diccionarios» and only «Guardar» writes it.
   * Source: learning-map-editor.md «Relate mode» (sequence diagram, quick picker) and
   * learning-map-inspector.md «Drafts and saving».
   * Given the map in «Relacionar» with no rule on «Diccionarios»
   * When the teacher drags from the handle of «Listas» onto «Diccionarios» and picks «Requiere»
   * Then a dashed pending line appears, «Diccionarios» opens with «Sin guardar», and «Guardar»
   *   sends PATCH /api/roadmap/nodes/n-5/rules with { mode: AND, prerequisite_node_ids: [n-4] }.
   */
  test('drags a requirement between two cards and saves it from the inspector', async ({
    page,
    backend,
  }) => {
    await dragRelation(page, 'n-4', { nodeId: 'n-5' });
    // While hovering, the target says it accepts the drop and the source is marked as such.
    await expect(card(page, 'n-5')).toHaveAttribute('data-drop', 'valid');
    await expect(card(page, 'n-4')).toHaveAttribute('data-drop', 'source');
    await expect(page.locator('svg.edges path.preview-link')).toHaveCount(1);
    await page.mouse.up();

    const picker = page.getByRole('dialog', { name: 'Crear relación' });
    await expect(picker).toBeVisible();
    await expect(picker).toContainText('«Diccionarios» requiere «Listas»');
    await expect(page.locator('svg.edges path.preview-link')).toHaveCount(0);
    // The picker opens next to the drop, inside the map.
    const viewport = await settledBox(page.locator('.viewport'));
    const pickerBox = await settledBox(picker);
    expect(pickerBox.x).toBeGreaterThanOrEqual(viewport.x);
    expect(pickerBox.x + pickerBox.width).toBeLessThanOrEqual(viewport.x + viewport.width + 1);

    await picker.getByRole('button', { name: 'Requiere', exact: true }).click();

    await expect(picker).toBeHidden();
    await expect(page.locator('svg.edges path.pending-link')).toHaveCount(1);
    const panel = inspector(page);
    await expect(panel.getByRole('heading', { level: 3, name: 'Diccionarios' })).toBeVisible();
    await expect(panel.getByRole('radio', { name: 'Con requisitos' })).toBeChecked();
    await expect(panel.locator('.requirement-list')).toContainText('Listas');
    await expect(footerStatus(page)).toContainText('Sin guardar');
    await expect(card(page, 'n-5')).toContainText('sin guardar');
    expect(backend.ruleWrites).toEqual([]);

    await panel.getByRole('button', { name: 'Guardar', exact: true }).click();

    await expect
      .poll(() => backend.lastWriteTo('/api/roadmap/nodes/n-5/rules'))
      .toEqual({ mode: 'AND', prerequisite_node_ids: ['n-4'] });
    await expect(footerStatus(page)).toHaveText('Guardado');
    // Saved: the dashed preview becomes a solid arrow derived from the rule.
    await expect(page.locator('svg.edges path.pending-link')).toHaveCount(0);
    await expect(page.locator('svg.edges path.edge')).toHaveCount(2);
  });

  /*
   * Flow: a drag that ends on empty space, or back on its own card, is cancelled.
   * Source: learning-map-editor.md «Casos borde» («Drop on the source card or empty space»).
   * Given the map in «Relacionar»
   * When the teacher drags from the handle of «Listas» and releases on empty map, then again on
   *   «Listas» itself
   * Then no quick picker opens, no dashed line stays and nothing is written.
   */
  test('cancels a drag released on empty space or on its own card', async ({ page, backend }) => {
    const viewport = await settledBox(page.locator('.viewport'));
    // Bottom-left corner of the map, away from the 48 px auto-pan band and from every region.
    await dragRelation(page, 'n-4', { x: viewport.x + 80, y: viewport.y + viewport.height - 80 });
    await expect(page.locator('svg.edges path.preview-link')).toHaveCount(1);
    await page.mouse.up();
    await expect(page.locator('svg.edges path.preview-link')).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Crear relación' })).toBeHidden();

    await dragRelation(page, 'n-4', { nodeId: 'n-4' });
    await expect(card(page, 'n-4')).toHaveAttribute('data-drop', 'source');
    await page.mouse.up();

    await expect(page.getByRole('dialog', { name: 'Crear relación' })).toBeHidden();
    await expect(page.locator('svg.edges path.pending-link')).toHaveCount(0);
    await expect(page.locator('[data-drop]')).toHaveCount(0);
    expect(backend.ruleWrites).toEqual([]);
  });

  /*
   * Flow: a requirement that would close a cycle is refused by the shared prerequisite policy,
   * while the informational types keep the drop valid.
   * Source: learning-map-editor.md «Relate mode» (`canConnect` = some type allowed, prerequisite
   * policy for REQUIRES) and the quick picker («a sentence for each»).
   * Given «Condicionales» already requires «Variables y tipos»
   * When the teacher drags from «Condicionales» onto «Variables y tipos» and releases
   * Then the picker opens with «Requiere» disabled and the cycle reason, «Recomienda» still
   *   enabled, and «Cancelar» closes it without any draft or write.
   */
  test('offers «Requiere» disabled when it would close a cycle', async ({ page, backend }) => {
    await dragRelation(page, 'n-2', { nodeId: 'n-1' });
    // Valid as a drop: «Recomienda» or «Relacionado» can still relate the pair.
    await expect(card(page, 'n-1')).toHaveAttribute('data-drop', 'valid');
    await page.mouse.up();

    const picker = page.getByRole('dialog', { name: 'Crear relación' });
    await expect(picker).toBeVisible();
    const requires = picker.getByRole('button', { name: 'Requiere', exact: true });
    await expect(requires).toBeDisabled();
    await expect(requires).toHaveAccessibleDescription(/formaría un ciclo de prerrequisitos/);
    await expect(picker.getByRole('button', { name: 'Recomienda', exact: true })).toBeEnabled();

    await picker.getByRole('button', { name: 'Cancelar' }).click();

    await expect(picker).toBeHidden();
    await expect(page.locator('svg.edges path.pending-link')).toHaveCount(0);
    await expect(footerStatus(page)).toHaveText('Guardado');
    expect(backend.ruleWrites).toEqual([]);
  });
});

/**
 * Relation view of the inspector: a REQUIRES arrow opened from the map or from «Conexiones»,
 * removed from the rule draft and restored.
 *
 * Source: docs/roadmap/learning-map-inspector.md, «Relation view» (state diagram and table).
 */
test.describe('learning map: relation view', () => {
  test.describe.configure({ timeout: TEST_TIMEOUT });
  test.use({ viewport: { width: 1600, height: 1000 } });

  test.beforeEach(async ({ page, backend }) => {
    void backend;
    await openLearningMap(page);
  });

  /*
   * Flow: clicking the arrow «Variables y tipos» → «Condicionales» opens the relation as a flow,
   * «Eliminar relación» leaves it pending removal and «Deshacer» restores the exact draft.
   * Source: learning-map-inspector.md «Relation view» (In the rule → Pending removal → Deshacer).
   * Given «Condicionales» requires «Variables y tipos» (saved)
   * When the teacher clicks the arrow's hit area, presses «Eliminar relación», then «Deshacer»
   * Then ORIGEN is «Condicionales» and DESTINO «Variables y tipos», «Pendiente de eliminación»
   *   shows and goes, the node's footer is «Guardado» again and nothing is written.
   */
  test('opens a requirement from its arrow, marks it for removal and undoes it', async ({
    page,
    backend,
  }) => {
    const arrow = page.locator('svg.edges path.edge-hit', {
      has: page.locator('title', { hasText: '«Condicionales» requiere «Variables y tipos»' }),
    });
    const point = await clickablePointOnEdge(arrow);
    await page.mouse.click(point.x, point.y);

    const panel = inspector(page);
    const ends = panel.locator('.edge-flow .edge-end');
    await expect(ends).toHaveCount(2);
    await expect(ends.nth(0)).toContainText('Origen');
    await expect(ends.nth(0)).toContainText('Condicionales');
    await expect(ends.nth(1)).toContainText('Destino');
    await expect(ends.nth(1)).toContainText('Variables y tipos');
    await expect(panel).toContainText(
      'Esta relación forma parte de la regla de desbloqueo del nodo de origen.',
    );

    await panel.getByRole('button', { name: 'Eliminar relación' }).click();

    const pending = panel.getByRole('status');
    await expect(pending).toContainText('Pendiente de eliminación');
    await expect(pending).toContainText(
      'La relación se eliminará cuando guardes los cambios de la regla.',
    );
    await expect(panel.getByRole('button', { name: 'Eliminar relación' })).toBeHidden();

    await panel.getByRole('button', { name: 'Deshacer' }).click();

    await expect(panel.getByRole('status')).toBeHidden();
    await expect(panel.getByRole('button', { name: 'Eliminar relación' })).toBeVisible();
    await panel.getByRole('button', { name: 'Volver' }).click();
    await expect(panel.getByRole('heading', { level: 3, name: 'Condicionales' })).toBeVisible();
    await expect(footerStatus(page)).toHaveText('Guardado');
    expect(backend.ruleWrites).toEqual([]);
  });

  /*
   * Flow: the same relation opened from a row of «Conexiones»; a removal kept pending reaches the
   * backend only when the owner's rule is saved.
   * Source: learning-map-inspector.md «Node view» (Conexiones) and «Relation view» (Pending
   * removal → Guardar on the rule).
   * Given «Condicionales» is selected with its incoming requirement
   * When the teacher unfolds «Conexiones», opens the «Variables y tipos» row, removes the relation,
   *   goes back and presses «Guardar»
   * Then the footer reads «Sin guardar» before saving and PATCH /api/roadmap/nodes/n-2/rules goes
   *   with an empty prerequisite list.
   */
  test('opens a requirement from «Conexiones» and saves its removal with the rule', async ({
    page,
    backend,
  }) => {
    const panel = inspector(page);
    await expect(panel.getByRole('heading', { level: 3, name: 'Condicionales' })).toBeVisible();
    const toggle = panel.getByRole('button', { name: /^Conexiones/ });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const connections = panel.locator('#graph-connections');
    await expect(connections).toContainText('Entrantes');
    const row = connections.locator('[data-relation-key]', { hasText: 'Variables y tipos' });
    await expect(row).toHaveCount(1);
    await row.click();

    const ends = panel.locator('.edge-flow .edge-end');
    await expect(ends.nth(0)).toContainText('Condicionales');
    await expect(ends.nth(1)).toContainText('Variables y tipos');
    await panel.getByRole('button', { name: 'Eliminar relación' }).click();
    await expect(panel.getByRole('status')).toContainText('Pendiente de eliminación');

    await panel.getByRole('button', { name: 'Volver' }).click();
    await expect(panel.getByRole('heading', { level: 3, name: 'Condicionales' })).toBeVisible();
    await expect(footerStatus(page)).toContainText('Sin guardar');
    expect(backend.ruleWrites).toEqual([]);
    await panel.getByRole('button', { name: 'Guardar', exact: true }).click();

    await expect
      .poll(() => backend.lastWriteTo('/api/roadmap/nodes/n-2/rules'))
      .toEqual({ mode: 'AND', prerequisite_node_ids: [] });
    await expect(footerStatus(page)).toHaveText('Guardado');
    await expect(page.locator('svg.edges path.edge')).toHaveCount(0);
  });
});
