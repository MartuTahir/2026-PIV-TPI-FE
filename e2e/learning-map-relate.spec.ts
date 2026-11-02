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
  // The handle only shows while its card has the focus (or is selected), as for a real user.
  await card(page, sourceId).focus();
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
 * Relating on the learning map: relations drawn by dragging from the handle of one card to another.
 *
 * Source: docs/roadmap/learning-map-editor.md, «Relate mode» and «Casos borde». The docs list the
 * drag in a real browser as the check still missing: jsdom specs fake `PointerEvent` and the
 * viewport size, so only Chromium proves pointer capture, world hit-testing and the drop anchor.
 */
test.describe('learning map: relating', () => {
  test.describe.configure({ timeout: TEST_TIMEOUT });
  test.use({ viewport: { width: 1600, height: 1000 } });

  test.beforeEach(async ({ page, backend }) => {
    void backend;
    await openLearningMap(page);
    // There is no mode switch any more: every card shows the handle a relation is dragged from.
    await expect(page.locator('[data-handle].node-handle')).toHaveCount(7);
  });

  /*
   * Flow: a pointer drag from «Listas» onto «Diccionarios» saves «Listas» as its prerequisite.
   * Given the map with no rule on «Diccionarios»
   * When the teacher drags from the handle of «Listas» and releases on «Diccionarios»
   * Then the target says it accepts the drop while hovering, a dashed preview follows the pointer,
   *   and on release the rule is written at once, as one tree, and the new arrow is drawn.
   */
  test('saves a requirement dragged from one card onto another', async ({ page, backend }) => {
    await dragRelation(page, 'n-4', { nodeId: 'n-5' });
    await expect(card(page, 'n-5')).toHaveAttribute('data-drop', 'valid');
    await expect(card(page, 'n-4')).toHaveAttribute('data-drop', 'source');
    await expect(page.locator('svg.edges path.preview-link')).toHaveCount(1);
    await page.mouse.up();

    await expect
      .poll(() => backend.lastWriteTo('/api/roadmap/nodes/n-5/rules'))
      .toEqual({ rule: { op: 'AND', operands: [{ element_id: 'n-4', element_type: 'NODE' }] } });
    await expect(page.locator('svg.edges path.preview-link')).toHaveCount(0);
    await expect(page.locator('svg.edges path.edge')).toHaveCount(2);
    await expect(footerStatus(page)).toHaveText('Guardado');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  /*
   * Flow: a requirement that would close a cycle is refused by the shared prerequisite policy.
   * Given «Condicionales» already requires «Variables y tipos»
   * When the teacher drags from «Condicionales» onto «Variables y tipos» and releases
   * Then the target is marked as invalid and nothing is written.
   */
  test('refuses a requirement that would close a cycle', async ({ page, backend }) => {
    await dragRelation(page, 'n-2', { nodeId: 'n-1' });
    await expect(card(page, 'n-1')).toHaveAttribute('data-drop', 'invalid');
    await page.mouse.up();

    await expect(page.locator('svg.edges path.preview-link')).toHaveCount(0);
    await expect(page.locator('svg.edges path.edge')).toHaveCount(1);
    await expect(footerStatus(page)).toHaveText('Guardado');
    expect(backend.ruleWrites).toEqual([]);
  });

  /*
   * Flow: a drag that ends back on its own card is cancelled.
   * Given the map
   * When the teacher drags from the handle of «Listas» and releases on «Listas» itself
   * Then the card is only marked as the source, no dashed line stays and nothing is written.
   */
  test('cancels a drag released on its own card', async ({ page, backend }) => {
    await dragRelation(page, 'n-4', { nodeId: 'n-4' });
    await expect(card(page, 'n-4')).toHaveAttribute('data-drop', 'source');
    await page.mouse.up();

    await expect(page.locator('svg.edges path.preview-link')).toHaveCount(0);
    await expect(page.locator('[data-drop]')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(backend.ruleWrites).toEqual([]);
  });

  /*
   * Flow: a drag released on empty space offers to create a node that already requires the source.
   * Given the map
   * When the teacher drags from the handle of «Listas» and releases on empty map
   * Then «¿Qué querés crear?» opens, writes nothing, and «Cancelar» closes it.
   */
  test('asks what to create when a drag is released on empty space', async ({ page, backend }) => {
    const viewport = await settledBox(page.locator('.viewport'));
    // Bottom-left corner of the map, away from the 48 px auto-pan band and from every region.
    await dragRelation(page, 'n-4', { x: viewport.x + 80, y: viewport.y + viewport.height - 80 });
    await expect(page.locator('svg.edges path.preview-link')).toHaveCount(1);
    await page.mouse.up();

    const dialog = page.getByRole('dialog', { name: '¿Qué querés crear?' });
    await expect(dialog).toBeVisible();
    await expect(page.locator('svg.edges path.preview-link')).toHaveCount(0);
    expect(backend.ruleWrites).toEqual([]);

    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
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
