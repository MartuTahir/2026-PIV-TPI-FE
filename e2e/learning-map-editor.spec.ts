import {
  card,
  expect,
  footerStatus,
  inspector,
  openLearningMap,
  test,
  TEST_TIMEOUT,
  unlockOption,
} from './roadmap-teacher.fixtures';

/**
 * The teacher's learning map (`/roadmap/teacher/course/:id/map`, «Mapa de aprendizaje» tab):
 * regions and cards on the map, and the node view of the inspector with its «Desbloqueo» tab,
 * per-node drafts and the footer that saves or discards them.
 *
 * Sources: docs/roadmap/learning-map-editor.md («What the map shows») and
 * docs/roadmap/learning-map-inspector.md («Node view», «Unlock tab», «Add requirement popover»,
 * «Drafts and saving»). Every request is answered by the fake backend of
 * `roadmap-teacher.fixtures.ts`; rule writes are asserted with their exact wire body.
 */
test.describe('learning map editor', () => {
  test.describe.configure({ timeout: TEST_TIMEOUT });
  test.use({ viewport: { width: 1600, height: 1000 } });

  test.beforeEach(async ({ page, backend }) => {
    void backend;
    await openLearningMap(page);
  });

  /*
   * Flow: opening the tab draws the course as regions, cards and the saved REQUIRES arrow, and the
   * inspector opens on the node named by `?node=`.
   * Source: learning-map-editor.md «What the map shows»; graph-editor-page `selectedId` (`?node=`); learning-map-inspector.md «Node view» (head and Conexiones).
   * Given a course of four units and seven nodes where «Condicionales» requires «Variables y tipos»
   * When the teacher opens «Mapa de aprendizaje»
   * Then every unit is a region holding its node cards, one solid arrow is drawn,
   *   and the inspector shows «Condicionales» with its status line and one incoming connection.
   */
  test('draws regions, cards and the saved arrow, and opens the node named by ?node=', async ({
    page,
  }) => {
    const map = page.getByRole('group', { name: 'Mapa de aprendizaje del curso' });
    // The count text now lives in the unit popover; what the region itself shows is its cards.
    for (const [name, cards] of [
      ['Fundamentos', 3],
      ['Estructuras de datos', 2],
      ['Algoritmos', 1],
      ['Proyecto integrador', 1],
    ] as const) {
      const region = map.getByRole('region', { name });
      await expect(region).toBeVisible();
      await expect(region.locator('[data-node]')).toHaveCount(cards);
    }
    await expect(card(page, 'n-2')).toContainText('Condicionales');
    await expect(card(page, 'n-2')).toContainText('Desafío práctico');
    // The locked style marks the only node with an unlock rule.
    await expect(page.locator('[data-node].is-locked')).toHaveCount(1);
    await expect(page.locator('[data-node="n-2"].is-locked')).toHaveCount(1);
    await expect(page.locator('svg.edges path.edge')).toHaveCount(1);

    const panel = inspector(page);
    await expect(panel.getByRole('heading', { level: 3, name: 'Condicionales' })).toBeVisible();
    await expect(panel).toContainText('Desafío práctico · Fundamentos');
    await expect(panel.locator('.unlock-state')).toContainText('1 requisito');
    await expect(card(page, 'n-2')).toHaveAttribute('aria-pressed', 'true');

    const toggle = panel.getByRole('button', { name: /^Conexiones/ });
    await expect(toggle).toContainText('1');
    await toggle.click();
    const connections = panel.locator('#graph-connections');
    await expect(connections.getByRole('heading', { name: 'Entrantes' })).toBeVisible();
    await expect(connections.locator('[data-relation-key]')).toHaveCount(1);
    await expect(connections).toContainText('Variables y tipos');
    await expect(footerStatus(page)).toHaveText('Guardado');
    await expect(panel.getByRole('button', { name: 'Guardar', exact: true })).toBeDisabled();
  });

  /*
   * Flow: pressing a card selects it; the inspector head follows with name, «type · unit», one
   * status line and, when there are any, «Conexiones».
   * Source: learning-map-inspector.md «Node view» (Head and Conexiones rows).
   * Given the map is open on «Condicionales»
   * When the teacher presses «Bucles», then «Variables y tipos»
   * Then «Bucles» reads «Se desbloquea automáticamente» with no connections, and «Variables y
   *   tipos» lists «Condicionales» under «Salientes».
   */
  test('selecting a node shows its name, status line and connections', async ({ page }) => {
    const panel = inspector(page);
    await card(page, 'n-3').click();
    await expect(card(page, 'n-3')).toHaveAttribute('aria-pressed', 'true');
    await expect(panel.getByRole('heading', { level: 3, name: 'Bucles' })).toBeVisible();
    await expect(panel).toContainText('Desafío teórico · Fundamentos');
    await expect(panel.locator('.unlock-state')).toContainText('Se desbloquea automáticamente');
    await expect(panel.getByRole('button', { name: /^Conexiones/ })).toHaveCount(0);

    await card(page, 'n-1').click();
    await expect(panel.getByRole('heading', { level: 3, name: 'Variables y tipos' })).toBeVisible();
    await panel.getByRole('button', { name: /^Conexiones/ }).click();
    const connections = panel.locator('#graph-connections');
    await expect(connections.getByRole('heading', { name: 'Salientes' })).toBeVisible();
    await expect(connections).toContainText('Condicionales');
  });

  /*
   * Flow: «Con requisitos», the «+ Agregar» popover search and «Guardar» write a node's first rule.
   * Source: learning-map-inspector.md «Unlock tab» (steps 1 and 4), «Add requirement popover»
   * (accent-insensitive search, click adds at once, popover stays open, «Listo») and «Drafts and
   * saving»; wire body per rule-wire.contract.spec.ts (flat rule → BackendRulesRequest).
   * Given «Bucles» unlocks automatically
   * When the teacher picks «Con requisitos», searches «VARIAB» in «+ Agregar», adds «Variables y
   *   tipos», closes with «Listo» and presses «Guardar»
   * Then the footer reads «Sin guardar» until the save, and PATCH /api/roadmap/nodes/n-3/rules goes
   *   with { mode: AND, prerequisite_node_ids: [n-1] }; the card gets its lock and arrow.
   */
  test('adds a requirement from the «+ Agregar» popover and saves the rule', async ({
    page,
    backend,
  }) => {
    const panel = inspector(page);
    await card(page, 'n-3').click();
    await panel.getByRole('tab', { name: 'Desbloqueo' }).click();
    await expect(panel.getByRole('radio', { name: 'Automático' })).toBeChecked();
    await expect(panel.getByRole('button', { name: 'Agregar requisito' })).toHaveCount(0);

    await unlockOption(page, 'Con requisitos').click();
    await expect(panel).toContainText('Todavía no hay requisitos.');
    await panel.getByRole('button', { name: 'Agregar requisito' }).click();

    const search = page.getByRole('searchbox', { name: 'Buscar nodo', exact: true });
    await expect(search).toBeVisible();
    await search.fill('VARIAB');
    const row = page.locator('.picker-row', { hasText: 'Variables y tipos' });
    await expect(row).toHaveCount(1);
    await expect(page.locator('.picker-row')).toHaveCount(1);
    await row.click();
    // Added at once; the popover stays open on the same results.
    await expect(row).toHaveAttribute('aria-pressed', 'true');
    await expect(row).toContainText('Ya está en la regla');
    await page.getByRole('button', { name: 'Listo' }).click();
    await expect(search).toBeHidden();

    await expect(panel.locator('.requirements .requirement-list')).toContainText(
      'Variables y tipos',
    );
    await expect(footerStatus(page)).toContainText('Sin guardar');
    await expect(card(page, 'n-3')).toContainText('sin guardar');
    await expect(page.locator('svg.edges path.pending-link')).toHaveCount(1);
    expect(backend.ruleWrites).toEqual([]);

    await panel.getByRole('button', { name: 'Guardar', exact: true }).click();

    await expect
      .poll(() => backend.lastWriteTo('/api/roadmap/nodes/n-3/rules'))
      .toEqual({ mode: 'AND', prerequisite_node_ids: ['n-1'] });
    expect(backend.ruleWrites).toHaveLength(1);
    await expect(footerStatus(page)).toHaveText('Guardado');
    await expect(page.locator('[data-node="n-3"].is-locked')).toHaveCount(1);
    await expect(card(page, 'n-3')).not.toContainText('sin guardar');
    await expect(page.locator('svg.edges path.edge')).toHaveCount(2);
  });

  /*
   * Flow: «Cualquiera» plus a minimum XP cannot travel as a flat list, so the rule goes as a tree.
   * Source: learning-map-inspector.md «Unlock tab» (steps 2 and 3); rule-wire.contract.spec.ts
   * («min_xp on the root group», BackendRuleTreeRequest).
   * Given «Condicionales» requires «Variables y tipos»
   * When the teacher adds «Bucles», switches «Cumplimiento» to «Cualquiera», types 120 in «XP
   *   mínimo» and saves
   * Then PATCH /api/roadmap/nodes/n-2/rules goes with { rule: { op: OR, operands: [n-1, n-3],
   *   min_xp: 120 } }, leaves in course order.
   */
  test('saves «Cualquiera» with a minimum XP as a rule tree', async ({ page, backend }) => {
    const panel = inspector(page);
    await expect(panel.getByRole('heading', { level: 3, name: 'Condicionales' })).toBeVisible();
    await panel.getByRole('button', { name: 'Agregar requisito' }).click();
    await page.getByRole('searchbox', { name: 'Buscar nodo', exact: true }).fill('bucles');
    await page.locator('.picker-row', { hasText: 'Bucles' }).click();
    await page.getByRole('button', { name: 'Listo' }).click();

    const match = panel.getByRole('group', { name: 'Cumplimiento' });
    await match.getByRole('button', { name: 'Cualquiera' }).click();
    await expect(match.getByRole('button', { name: 'Cualquiera' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await panel.getByRole('spinbutton', { name: 'XP mínimo (opcional)' }).fill('120');
    await expect(panel.locator('.requirements .requirement-list .requirement')).toHaveCount(2);
    await expect(footerStatus(page)).toContainText('Sin guardar');

    await panel.getByRole('button', { name: 'Guardar', exact: true }).click();

    await expect
      .poll(() => backend.lastWriteTo('/api/roadmap/nodes/n-2/rules'))
      .toEqual({
        rule: {
          op: 'OR',
          operands: [{ element_id: 'n-1' }, { element_id: 'n-3' }],
          min_xp: 120,
        },
      });
    await expect(footerStatus(page)).toHaveText('Guardado');
  });

  /*
   * Flow: «Automático» empties the draft as an unsaved change and «Descartar» restores the saved
   * rule without any request.
   * Source: learning-map-inspector.md «Unlock tab» (`stashedDraft`) and «Node view» (footer
   * «Descartar» only when there are changes).
   * Given «Condicionales» requires «Variables y tipos» (saved)
   * When the teacher picks «Automático», then presses «Descartar»
   * Then the requirements disappear with «Sin guardar», and after discarding «Con requisitos» is
   *   back with «Variables y tipos», the footer reads «Guardado» and nothing was written.
   */
  test('«Automático» drafts an open node and «Descartar» restores the saved rule', async ({
    page,
    backend,
  }) => {
    const panel = inspector(page);
    await expect(panel.getByRole('heading', { level: 3, name: 'Condicionales' })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Descartar' })).toHaveCount(0);

    await unlockOption(page, 'Automático').click();

    await expect(panel.getByRole('radio', { name: 'Automático' })).toBeChecked();
    await expect(panel.locator('.requirements .requirement-list')).toHaveCount(0);
    await expect(panel.getByRole('group', { name: 'Cumplimiento' })).toHaveCount(0);
    await expect(footerStatus(page)).toContainText('Sin guardar');
    await expect(card(page, 'n-2')).toContainText('sin guardar');

    await panel.getByRole('button', { name: 'Descartar' }).click();

    await expect(panel.getByRole('radio', { name: 'Con requisitos' })).toBeChecked();
    await expect(panel.locator('.requirements .requirement-list')).toContainText(
      'Variables y tipos',
    );
    await expect(footerStatus(page)).toHaveText('Guardado');
    await expect(panel.getByRole('button', { name: 'Descartar' })).toHaveCount(0);
    await expect(card(page, 'n-2')).not.toContainText('sin guardar');
    expect(backend.ruleWrites).toEqual([]);
  });

  /*
   * Flow: removing the last requirement with its × keeps the node in «Con requisitos».
   * Source: learning-map-inspector.md «Casos borde» («Removing the last requirement in Con
   * requisitos»).
   * Given «Condicionales» requires only «Variables y tipos»
   * When the teacher presses «Quitar requisito Variables y tipos»
   * Then «Con requisitos» stays checked with the empty-list hint, and the footer reads «Sin guardar».
   */
  test('removing the last requirement keeps «Con requisitos»', async ({ page, backend }) => {
    const panel = inspector(page);
    await panel.getByRole('button', { name: 'Quitar requisito Variables y tipos' }).click();

    await expect(panel.getByRole('radio', { name: 'Con requisitos' })).toBeChecked();
    await expect(panel).toContainText('Todavía no hay requisitos.');
    await expect(footerStatus(page)).toContainText('Sin guardar');
    expect(backend.ruleWrites).toEqual([]);
  });
});
