import type { OutputEmitterRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { LayoutResult } from '../../domain/map-layout/map-layout';
import {
  LearningMapCanvasComponent,
  type LearningMapNode,
  type LearningMapRelation,
  type LearningMapUnit,
} from './learning-map-canvas.component';

const node = (id: string, name: string, extra: Partial<LearningMapNode> = {}): LearningMapNode => ({
  id,
  name,
  typeLabel: 'Desafío teórico',
  glyph: '🧠',
  landmark: false,
  optional: false,
  summary: '',
  draft: false,
  ...extra,
});

/** A saved prerequisite by default (solid, directed); each case overrides what it needs. */
const relation = (
  key: string,
  sourceId: string,
  targetId: string,
  extra: Partial<LearningMapRelation> = {},
): LearningMapRelation => ({
  key,
  sourceId,
  targetId,
  kind: 'requires',
  lineStyle: 'solid',
  directed: true,
  label: 'Requiere',
  sentence: `«${targetId}» requiere «${sourceId}»`,
  hidden: false,
  ...extra,
});

/** A region of `count` cards named `<prefix>1` … `<prefix>N`, in display order. */
const unitOf = (
  id: string,
  name: string,
  prefix: string,
  count: number,
  landmarks: readonly string[] = [],
): LearningMapUnit => ({
  id,
  name,
  icon: '🧪',
  accent: 'primary',
  nodes: Array.from({ length: count }, (_, index) => {
    const nodeId = `${prefix}${index + 1}`;
    return node(nodeId, nodeId, { landmark: landmarks.includes(nodeId) });
  }),
});

const UNITS: LearningMapUnit[] = [
  {
    id: 'u1',
    name: 'Fundamentos',
    icon: '🌲',
    accent: 'success',
    nodes: [node('A', 'Introducción'), node('D', 'Lectura extra', { optional: true })],
  },
  {
    id: 'u3',
    name: 'Proyecto',
    icon: '🌋',
    accent: 'warning',
    nodes: [node('E', 'Entrega final', { summary: 'Introducción · ≥ 200 XP', draft: true })],
  },
  { id: 'u4', name: 'Vacía', icon: '🗺️', accent: 'neutral', nodes: [] },
];

const REQUIRES_A_E = relation('REQUIRES:A->E', 'A', 'E', {
  sentence: '«Entrega final» requiere «Introducción»',
});

let fixture: ComponentFixture<LearningMapCanvasComponent>;

/** Renders the canvas with the given map; extra inputs are set before the first render. */
function mount(
  units: readonly LearningMapUnit[],
  relations: readonly LearningMapRelation[] = [],
  inputs: Readonly<Record<string, unknown>> = {},
): ComponentFixture<LearningMapCanvasComponent> {
  TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  const created = TestBed.createComponent(LearningMapCanvasComponent);
  created.componentRef.setInput('units', units);
  created.componentRef.setInput('relations', relations);
  for (const [name, value] of Object.entries(inputs)) created.componentRef.setInput(name, value);
  created.detectChanges();
  return created;
}

/** Changes one input the way the page would, and renders. */
function setInput(name: string, value: unknown): void {
  fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
}

/** Records every value an output emits. */
function collect<T>(output: OutputEmitterRef<T>): T[] {
  const values: T[] = [];
  output.subscribe(value => values.push(value));
  return values;
}

const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
const cards = (): HTMLButtonElement[] =>
  Array.from(host().querySelectorAll<HTMLButtonElement>('button[data-node]'));
const cardIds = (): string[] => cards().map(card => card.dataset['node'] ?? '');
const card = (id: string): HTMLButtonElement =>
  host().querySelector<HTMLButtonElement>(`button[data-node="${id}"]`)!;
const region = (unitId: string): HTMLElement =>
  host().querySelector<HTMLElement>(`section[aria-labelledby="lm-region-${unitId}"]`)!;
const regionCardIds = (unitId: string): string[] =>
  Array.from(region(unitId).querySelectorAll<HTMLButtonElement>('button[data-node]')).map(
    item => item.dataset['node'] ?? '',
  );
const announcement = (): string =>
  host().querySelector('p.visually-hidden[aria-live]')?.textContent?.trim() ?? '';
const text = (element: Element | null): string =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
const edgeGroup = (lineStyle: string): SVGGElement =>
  host().querySelector<SVGGElement>(`g.edge-group[data-style="${lineStyle}"]`)!;
const hitArea = (title: string): SVGPathElement =>
  Array.from(host().querySelectorAll<SVGPathElement>('path.edge-hit')).find(
    path => text(path) === title,
  )!;
// SVG elements have no `click()` in jsdom, so relation hit areas get a dispatched click.
const clickSvg = (element: Element): void => {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  fixture.detectChanges();
};
const clickButton = (button: HTMLElement): void => {
  button.click();
  fixture.detectChanges();
};
// The layout is a protected signal; reading it gives the world coordinates the canvas painted.
const layout = (): LayoutResult =>
  (fixture.componentInstance as unknown as { layout: () => LayoutResult }).layout();

/**
 * Core of the map: what the teacher sees first (regions, cards, their words) and the two basic
 * gestures on cards (select, or pick a source and a target in «Relacionar»). If this breaks, the
 * teacher either cannot read the course structure or cannot start editing it.
 */
describe('LearningMapCanvasComponent', () => {
  beforeEach(() => {
    fixture = mount(UNITS, [REQUIRES_A_E]);
  });

  afterEach(() => TestBed.resetTestingModule());

  // Rule: every unit is a region, empty ones too, and every node a compact card
  // (learning-map-editor.md › What the map shows).
  // Given three units, one without nodes,
  // When the canvas renders,
  // Then there are three regions, the empty one offers «+ Agregar primer nodo», and the cards
  // carry their «sin guardar» and «opcional» marks.
  it('draws every unit as a region, empty ones compact, with compact cards', () => {
    const content = host().textContent ?? '';

    expect(host().querySelectorAll('section.region')).toHaveLength(3);
    expect(content).toContain('Vacía');
    expect(content).toContain('+ Agregar primer nodo');
    expect(cards().map(item => item.dataset['node'])).toEqual(['A', 'D', 'E']);
    expect(content).toContain('sin guardar');
    expect(content).toContain('opcional');
  });

  // Rule: relations are drawn by the router between card ports
  // (learning-map-layout.md › Routing the arrows).
  // Given one prerequisite between two shown cards,
  // When the canvas renders,
  // Then exactly one relation line is painted.
  it('routes the relation between the cards', () => {
    expect(host().querySelectorAll('path.edge')).toHaveLength(1);
  });

  // Rule: in «Seleccionar» a card click selects the node; the page echoes the selection back
  // (learning-map-editor.md › Code map: the canvas is presentational).
  // Given the select mode,
  // When the teacher clicks «Entrega final» and the page sets it as selected,
  // Then `selectNode` carries its id and the card is pressed.
  it('emits the selected node and marks it pressed', () => {
    const selected = collect(fixture.componentInstance.selectNode);

    cards()[2].click();
    setInput('selectedId', 'E');

    expect(selected).toEqual(['E']);
    expect(cards()[2].getAttribute('aria-pressed')).toBe('true');
  });

  // Rule: keyboard users relate by pressing two cards in a row; Escape drops the picked source
  // (learning-map-editor.md › Relate mode).
  // Given «Relacionar» mode,
  // When the teacher picks a source, presses Escape, then picks a source and a target,
  // Then only the second, complete pair is emitted.
  it('picks a source then a target in connect mode, and Escape cancels', () => {
    const connections = collect(fixture.componentInstance.connectRequested);
    setInput('connectMode', true);

    cards()[0].click();
    fixture.detectChanges();
    expect(host().textContent).toContain('Origen de la relación');
    cards()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    cards()[0].click();
    cards()[2].click();

    // The pair is what matters; the event also carries where the picker should open.
    expect(connections.map(({ sourceId, targetId }) => ({ from: sourceId, to: targetId }))).toEqual(
      [{ from: 'A', to: 'E' }],
    );
  });

  // Rule: collapsed regions keep only their header and say so to assistive tech
  // (learning-map-editor.md › What the map shows: three views).
  // Given «Fundamentos» open,
  // When the teacher presses its collapse toggle,
  // Then the toggle reports aria-expanded="false" and only the other region's card remains.
  it('collapses a region and says so with aria-expanded', () => {
    const toggle = host().querySelector<HTMLButtonElement>('section.region .region-toggle')!;

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(cards().map(item => item.dataset['node'])).toEqual(['E']);
  });

  // Rule: every region shows its biome, level, node count and accessible collapse control.
  // Given «Fundamentos» with two nodes and «Vacía» with none,
  // When the canvas renders,
  // Then each header shows its icon, name, count and collapse state.
  it('labels each region with icon, accent, name and count', () => {
    const fundamentos = region('u1');
    const empty = region('u4');

    expect(fundamentos.getAttribute('data-accent')).toBe('success');
    expect(fundamentos.getAttribute('data-view')).toBe('expanded');
    expect(text(fundamentos.querySelector('.region-icon'))).toBe('🌲');
    expect(text(fundamentos.querySelector('.region-name'))).toBe('Fundamentos');
    expect(text(fundamentos.querySelector('.region-count'))).toBe('2 nodos');
    expect(fundamentos.querySelector('.region-toggle')).not.toBeNull();
    expect(empty.classList.contains('is-empty')).toBe(true);
    expect(text(empty.querySelector('.region-count'))).toBe('0 nodos');
    expect(empty.querySelector('.region-toggle')?.getAttribute('aria-expanded')).toBe('true');
    expect(empty.querySelector('ul.cards')).toBeNull();
  });

  // Rule: a card shows glyph, name and type, plus «opcional» and «sin guardar»; the lock glyph
  // appears only when the node has an unlock rule (learning-map-editor.md › What the map shows).
  // Given an optional node without rule and a drafted node with a rule,
  // When the canvas renders,
  // Then the meta line and the lock glyph follow those flags.
  it('shows type, optional and draft marks, and the lock only when there is a rule', () => {
    expect(text(card('D').querySelector('.card-glyph'))).toBe('🧠');
    expect(text(card('D').querySelector('.card-name'))).toBe('Lectura extra');
    expect(text(card('D').querySelector('.card-meta'))).toBe('Desafío teórico · opcional');
    expect(card('D').classList.contains('is-optional')).toBe(true);
    expect(card('D').querySelector('.card-lock')).toBeNull();
    expect(text(card('E').querySelector('.card-meta'))).toBe('Desafío teórico · sin guardar');
    expect(card('E').querySelector('.card-lock')).not.toBeNull();
  });

  // Rule: each card says in words what the glyphs show, for screen reader users
  // (component JSDoc: «each card says in words…»).
  // Given the optional node and the drafted node with a rule,
  // When their descriptions are read,
  // Then they spell out type, «opcional», the unlock rule (or its absence) and the draft.
  it('describes each card in words through aria-describedby', () => {
    const descriptionOf = (id: string): string =>
      text(host().querySelector(`#${card(id).getAttribute('aria-describedby')}`));

    expect(descriptionOf('D')).toBe(
      'Desafío teórico. opcional. Sin prerrequisitos: se abre al entrar.',
    );
    expect(descriptionOf('E')).toBe(
      'Desafío teórico. Se desbloquea con Introducción · ≥ 200 XP. La regla tiene cambios sin guardar',
    );
  });

  // Rule: landmarks (boss, milestone) are styled apart so the teacher spots them
  // (LearningMapNode.landmark).
  // Given a node flagged as landmark,
  // When the canvas renders,
  // Then its card carries the landmark class and the others do not.
  it('marks landmark cards', () => {
    fixture.destroy();
    TestBed.resetTestingModule();
    fixture = mount([
      { ...UNITS[0], nodes: [node('A', 'Introducción', { landmark: true }), UNITS[0].nodes[1]] },
    ]);

    expect(card('A').classList.contains('is-landmark')).toBe(true);
    expect(card('D').classList.contains('is-landmark')).toBe(false);
  });

  // Rule: the region name is a button that selects the unit for the inspector
  // (learning-map-editor.md › Screen structure).
  // Given the map,
  // When the teacher presses «Proyecto» and the page selects it,
  // Then `selectUnit` carries «u3», that region is marked and only its name is pressed, while
  // cards are not dimmed: a unit selection does not hide the map.
  it('selects a unit from its name and marks the region without dimming cards', () => {
    const units = collect(fixture.componentInstance.selectUnit);

    clickButton(region('u3').querySelector<HTMLButtonElement>('.region-name')!);
    setInput('selectedUnitId', 'u3');

    expect(units).toEqual(['u3']);
    expect(region('u3').classList.contains('is-selected')).toBe(true);
    expect(region('u1').classList.contains('is-selected')).toBe(false);
    expect(region('u3').querySelector('.region-name')?.getAttribute('aria-pressed')).toBe('true');
    expect(region('u1').querySelector('.region-name')?.getAttribute('aria-pressed')).toBe('false');
    expect(cards().map(item => item.getAttribute('data-emphasis'))).toEqual([
      'normal',
      'normal',
      'normal',
    ]);
  });

  // Rule: an empty region offers «+ Agregar primer nodo», which the page turns into the course
  // map where node creation lives (learning-map-editor.md › What the map shows).
  // Given the empty region «Vacía»,
  // When the teacher presses its call to action,
  // Then `addNode` carries the region's id.
  it('asks for a first node from an empty region', () => {
    const added = collect(fixture.componentInstance.addNode);

    clickButton(region('u4').querySelector<HTMLButtonElement>('.region-empty button')!);

    expect(added).toEqual(['u4']);
  });

  // Rule: the collapse toggle names its action and the region, and reopening restores the
  // region's default view (component: toggleCollapsed).
  // Given «Fundamentos» open,
  // When the teacher collapses and reopens it,
  // Then the label and glyph switch, both changes are announced, and its cards come back.
  it('switches the toggle label, glyph and announcement both ways', () => {
    const toggle = region('u1').querySelector<HTMLButtonElement>('.region-toggle')!;
    expect(toggle.getAttribute('aria-label')).toBe('Colapsar «Fundamentos»');
    expect(text(toggle)).toBe('▾');

    clickButton(toggle);
    expect(region('u1').getAttribute('data-view')).toBe('collapsed');
    expect(toggle.getAttribute('aria-label')).toBe('Expandir «Fundamentos»');
    expect(text(toggle)).toBe('▸');
    expect(announcement()).toBe('«Fundamentos» colapsada.');

    clickButton(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(regionCardIds('u1')).toEqual(['A', 'D']);
    expect(announcement()).toBe('«Fundamentos» expandida: se ven todos sus nodos.');
  });

  // Rule: a relation whose end is hidden by its region's view is still drawn, from the region,
  // and choosing it expands the region instead of selecting (learning-map-layout.md › Casos borde).
  // Given «Fundamentos» collapsed, hiding the source of «Entrega final requiere Introducción»,
  // When the teacher clicks that line,
  // Then no relation is selected, the region opens again and the change is announced.
  it('keeps a relation into a collapsed region and reopens the region when it is chosen', () => {
    const chosen = collect(fixture.componentInstance.selectRelation);
    clickButton(region('u1').querySelector<HTMLButtonElement>('.region-toggle')!);
    expect(host().querySelectorAll('path.edge')).toHaveLength(1);

    clickSvg(hitArea('«Entrega final» requiere «Introducción»'));

    expect(chosen).toEqual([]);
    expect(region('u1').getAttribute('data-view')).toBe('expanded');
    expect(cardIds()).toEqual(['A', 'D', 'E']);
    expect(announcement()).toBe('Se expandieron las regiones para ver cada relación.');
  });

  // Rule: in «Relacionar» a click picks, it never selects; the source is marked visually, by
  // aria-pressed and in words (learning-map-editor.md › Relate mode).
  // Given «Relacionar» mode,
  // When the teacher presses «Introducción»,
  // Then no node is selected, the card is the pressed source and the next step is announced.
  it('marks the picked source and never selects in connect mode', () => {
    const selected = collect(fixture.componentInstance.selectNode);
    setInput('connectMode', true);

    clickButton(card('A'));

    expect(selected).toEqual([]);
    expect(card('A').classList.contains('is-source')).toBe(true);
    expect(card('A').getAttribute('aria-pressed')).toBe('true');
    expect(text(host().querySelector('#lm-desc-A'))).toContain('Origen de la relación');
    expect(announcement()).toBe('Origen: «Introducción». Elegí el destino.');
  });

  // Rule: pressing the source again is how a keyboard user backs out (component: activate).
  // Given «Introducción» picked as source,
  // When the teacher presses it again,
  // Then nothing is emitted, the source is released and «Relación cancelada» is announced.
  it('cancels when the source card is pressed twice', () => {
    const connections = collect(fixture.componentInstance.connectRequested);
    setInput('connectMode', true);

    clickButton(card('A'));
    clickButton(card('A'));

    expect(connections).toEqual([]);
    expect(card('A').classList.contains('is-source')).toBe(false);
    expect(announcement()).toBe('Relación cancelada');
  });

  it('requests a prerequisite directly after picking two cards', () => {
    const connections = collect(fixture.componentInstance.connectRequested);
    setInput('connectMode', true);
    clickButton(card('A'));
    clickButton(card('E'));
    expect(connections).toEqual([
      { sourceId: 'A', sourceKind: 'node', targetId: 'E', targetKind: 'node' },
    ]);
  });

  it('draws the ghost and requests a valid pointer connection without selecting a node', () => {
    const requests = collect(fixture.componentInstance.connectRequested);
    const selected = collect(fixture.componentInstance.selectNode);
    const canvas = fixture.componentInstance as unknown as {
      startRelationDrag(event: PointerEvent, endpoint: { id: string; kind: 'node' }): void;
      onPointerMove(event: PointerEvent): void;
      onPointerUp(event: PointerEvent): void;
    };
    const pointer = (x: number, y: number): PointerEvent =>
      ({
        button: 0,
        pointerId: 1,
        clientX: x,
        clientY: y,
        preventDefault: () => undefined,
        stopPropagation: () => undefined,
      }) as PointerEvent;
    const source = layout().nodes.get('A')!;
    const target = layout().nodes.get('E')!;
    canvas.startRelationDrag(pointer(source.x, source.y), { id: 'A', kind: 'node' });
    canvas.onPointerMove(pointer(target.x + 10, target.y + 10));
    fixture.detectChanges();
    expect(host().querySelector('.preview-link')).not.toBeNull();
    expect(text(host().querySelector('.connection-feedback'))).toContain('Destino válido');
    canvas.onPointerUp(pointer(target.x + 10, target.y + 10));
    expect(requests).toEqual([
      { sourceId: 'A', sourceKind: 'node', targetId: 'E', targetKind: 'node' },
    ]);
    expect(selected).toEqual([]);
  });

  it('supports keyboard port connections to section headers and validation feedback', () => {
    const connections = collect(fixture.componentInstance.connectRequested);
    setInput('validateConnection', () => ({ allowed: false, reason: 'Destino bloqueado' }));
    const source = card('A').parentElement!.querySelector<HTMLButtonElement>('.node-handle')!;
    const target = region('u3').querySelector<HTMLButtonElement>('.region-handle')!;
    clickButton(source);
    clickButton(target);
    expect(connections).toEqual([]);
    expect(announcement()).toBe('Destino bloqueado');
    setInput('validateConnection', () => ({ allowed: true, reason: '' }));
    clickButton(target);
    expect(connections).toEqual([
      { sourceId: 'A', sourceKind: 'node', targetId: 'u3', targetKind: 'section' },
    ]);
  });

  it('opens creation when a relation drag lands in a section body or empty space', () => {
    const creations = collect(fixture.componentInstance.createRequested);
    const connections = collect(fixture.componentInstance.connectRequested);
    const canvas = fixture.componentInstance as unknown as {
      startRelationDrag(event: PointerEvent, endpoint: { id: string; kind: 'node' }): void;
      onPointerMove(event: PointerEvent): void;
      onPointerUp(event: PointerEvent): void;
    };
    const pointer = (x: number, y: number): PointerEvent =>
      ({
        button: 0,
        pointerId: 1,
        clientX: x,
        clientY: y,
        preventDefault: () => undefined,
        stopPropagation: () => undefined,
      }) as PointerEvent;
    const source = layout().nodes.get('A')!;
    const destination = layout().regions.get('u4')!;
    canvas.startRelationDrag(pointer(source.x, source.y), { id: 'A', kind: 'node' });
    const body = pointer(
      destination.x + destination.width / 2,
      destination.y + destination.height - 5,
    );
    canvas.onPointerMove(body);
    canvas.onPointerUp(body);
    canvas.startRelationDrag(pointer(source.x, source.y), { id: 'A', kind: 'node' });
    const empty = pointer(layout().width + 200, layout().height + 200);
    canvas.onPointerMove(empty);
    canvas.onPointerUp(empty);
    expect(creations).toEqual([{ sectionId: 'u4', prerequisiteId: 'A' }, { prerequisiteId: 'A' }]);
    expect(connections).toEqual([]);
  });

  it('confirms removing a focused prerequisite arrow and emits typed endpoints', () => {
    const requests = collect(fixture.componentInstance.removeEdgeRequested);
    const edge = host().querySelector<SVGElement>('[data-edge-key]')!;
    edge.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    const remove = host().querySelector<HTMLButtonElement>('.edge-actions button')!;
    clickButton(remove);
    const confirm = host().querySelector<HTMLButtonElement>(
      '.edge-actions button[variant="danger"]',
    )!;
    expect(requests).toEqual([]);
    clickButton(confirm);
    expect(requests).toEqual([{ ownerId: 'E', ownerKind: 'node', leafId: 'A', leafKind: 'node' }]);
  });

  it('opens inline removal confirmation with Delete on the focused arrow', () => {
    const edge = host().querySelector<SVGElement>('[data-edge-key]')!;
    edge.dispatchEvent(new FocusEvent('focus'));
    edge.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
    expect(host().querySelector('.edge-actions [role="group"]')).not.toBeNull();
  });

  it('requests contextual creation from section and node add controls', () => {
    const requests = collect(fixture.componentInstance.createRequested);
    clickButton(region('u1').querySelector<HTMLButtonElement>('.region-add')!);
    clickButton(card('A').parentElement!.querySelector<HTMLButtonElement>('.node-add')!);
    expect(requests).toEqual([{ sectionId: 'u1' }, { sectionId: 'u1', prerequisiteId: 'A' }]);
  });

  it('requests the same contextual creation with N on a section or node', () => {
    const requests = collect(fixture.componentInstance.createRequested);
    region('u1')
      .querySelector<HTMLButtonElement>('[data-section]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true, cancelable: true }));
    card('A').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'n', bubbles: true, cancelable: true }),
    );
    expect(requests).toEqual([{ sectionId: 'u1' }, { sectionId: 'u1', prerequisiteId: 'A' }]);
  });

  it('keeps section origin kind in keyboard creation requests', () => {
    const requests = collect(fixture.componentInstance.createRequested);
    clickButton(region('u1').querySelector<HTMLButtonElement>('.region-handle')!);
    const create = Array.from(region('u4').querySelectorAll<HTMLButtonElement>('button')).find(
      button => text(button) === 'Crear acá',
    )!;
    clickButton(create);
    expect(requests).toEqual([
      { sectionId: 'u4', prerequisiteId: 'u1', prerequisiteKind: 'section' },
    ]);
  });

  it('requests creation inside a section with a selected prerequisite', () => {
    const requests = collect(fixture.componentInstance.createRequested);
    clickButton(card('A').parentElement!.querySelector<HTMLButtonElement>('.node-handle')!);
    const create = Array.from(region('u4').querySelectorAll<HTMLButtonElement>('button')).find(
      button => text(button) === 'Crear acá',
    )!;
    clickButton(create);
    expect(requests).toEqual([{ sectionId: 'u4', prerequisiteId: 'A' }]);
  });

  // Rule: in «Relacionar» aria-pressed tells the picked source, not the selection, so a screen
  // reader never hears two different «pressed» meanings at once (template: aria-pressed).
  // Given «Entrega final» selected by the page,
  // When the mode switches to «Relacionar» with no source picked,
  // Then no card reports itself as pressed.
  it('reports the source, not the selection, as pressed in connect mode', () => {
    setInput('selectedId', 'E');
    expect(card('E').getAttribute('aria-pressed')).toBe('true');

    setInput('connectMode', true);

    expect(cards().map(item => item.getAttribute('aria-pressed'))).toEqual([
      'false',
      'false',
      'false',
    ]);
  });

  // Rule: a picked source belongs to one visit to «Relacionar»: leaving the mode drops it
  // silently (component: connectFrom is linked to connectMode).
  // Given «Introducción» picked as source,
  // When the mode switches to «Seleccionar» and back, and «Entrega final» is pressed,
  // Then the source mark is gone with nothing announced, and that press picks a new source
  // instead of completing a relation from the stale one.
  it('forgets a picked source when connect mode is switched off', () => {
    const connections = collect(fixture.componentInstance.connectRequested);
    setInput('connectMode', true);
    clickButton(card('A'));
    const picked = announcement();

    setInput('connectMode', false);
    expect(card('A').classList.contains('is-source')).toBe(false);
    expect(text(host().querySelector('#lm-desc-A'))).not.toContain('Origen de la relación');
    expect(announcement()).toBe(picked);

    setInput('connectMode', true);
    expect(card('A').getAttribute('aria-pressed')).toBe('false');
    clickButton(card('E'));

    expect(connections).toEqual([]);
    expect(card('E').classList.contains('is-source')).toBe(true);
    expect(announcement()).toBe('Origen: «Entrega final». Elegí el destino.');
  });
});

/**
 * Summarised regions: a unit with many nodes opens showing only four cards, so a large course
 * never floods the map. Which four matters to the teacher: where a student can start (entry
 * points), the landmarks, and always the node they are working on.
 */
describe('LearningMapCanvasComponent region views', () => {
  // «L9» is the prerequisite of L1–L8, so only L9 and L10 are entry points; L5 is a landmark.
  // The informational L1 → L10 link must not take L10's entry-point status away.
  const LAB = unitOf('lab', 'Laboratorio', 'L', 10, ['L5']);
  const LAB_RELATIONS: LearningMapRelation[] = [
    ...Array.from({ length: 8 }, (_, index) =>
      relation(`REQUIRES:L9->L${index + 1}`, 'L9', `L${index + 1}`),
    ),
    relation('rel-info', 'L1', 'L10', { kind: 'info', lineStyle: 'dashed', label: 'Recomienda' }),
  ];

  beforeEach(() => {
    fixture = mount([LAB], LAB_RELATIONS);
  });

  afterEach(() => TestBed.resetTestingModule());

  const moreButton = (): HTMLButtonElement | null =>
    region('lab').querySelector<HTMLButtonElement>('.region-more');

  // Rule: regions with more than eight nodes open summarised: four cards and «+N más»
  // (learning-map-editor.md › What the map shows; SUMMARY_THRESHOLD = 8, SUMMARY_SIZE = 4).
  // Given a ten-node unit,
  // When the canvas renders,
  // Then the region is in summary view with four cards and «+6 más», and still counts ten nodes.
  it('opens a large region summarised with «+N más»', () => {
    expect(region('lab').getAttribute('data-view')).toBe('summary');
    expect(cards()).toHaveLength(4);
    expect(text(moreButton())).toBe('+6 más');
    expect(text(region('lab').querySelector('.region-count'))).toBe('10 nodos');
  });

  // Rule: the summary keeps entry points (no prerequisite) and landmarks first, then fills the
  // free slots in display order, and shows them in display order (component: visibleNodes).
  // Given entry points L9 and L10 and landmark L5, all late in display order,
  // When the region is summarised,
  // Then those three are shown, plus L1 as the first filler, in display order.
  it('summarises with entry points and landmarks first, in display order', () => {
    expect(cardIds()).toEqual(['L1', 'L5', 'L9', 'L10']);
  });

  // Rule: the selected node always stays visible in the summary, so the focus never points at a
  // hidden card (learning-map-editor.md › What the map shows).
  // Given the summarised region,
  // When the page selects L7, which the summary would otherwise hide,
  // Then L7 is shown and the filler L1 gives up its slot.
  it('always keeps the selected node in the summary', () => {
    setInput('selectedId', 'L7');

    expect(cardIds()).toEqual(['L5', 'L7', 'L9', 'L10']);
  });

  // Rule: «+N más» expands the region and «Resumir» brings the summary back; both are announced
  // (template: region-more buttons; i18n graphEditor.canvas.view.*).
  // Given the summarised region,
  // When the teacher presses «+6 más» and then «Resumir»,
  // Then all ten cards appear with a «Resumir» button, and then the same four return.
  it('expands with «+N más» and summarises again with «Resumir»', () => {
    clickButton(moreButton()!);
    expect(region('lab').getAttribute('data-view')).toBe('expanded');
    expect(cards()).toHaveLength(10);
    expect(text(moreButton())).toBe('Resumir');
    expect(announcement()).toBe('«Laboratorio» expandida: se ven todos sus nodos.');

    clickButton(moreButton()!);
    expect(region('lab').getAttribute('data-view')).toBe('summary');
    expect(cardIds()).toEqual(['L1', 'L5', 'L9', 'L10']);
    expect(announcement()).toBe('«Laboratorio» resumida: se ven los nodos de entrada y los hitos.');
  });

  // Rule: reopening a collapsed region goes back to its default view, not to the last one the
  // teacher chose (component: toggleCollapsed «collapsed ↔ the region's default open view»).
  // Given the region expanded by hand,
  // When the teacher collapses it and opens it again,
  // Then it shows the four-card summary.
  it('reopens a collapsed large region in its default summary view', () => {
    clickButton(moreButton()!);
    const toggle = region('lab').querySelector<HTMLButtonElement>('.region-toggle')!;

    clickButton(toggle);
    expect(cards()).toHaveLength(0);
    expect(moreButton()).toBeNull();
    clickButton(toggle);

    expect(region('lab').getAttribute('data-view')).toBe('summary');
    expect(cards()).toHaveLength(4);
  });

  // Rule: the threshold is «more than eight»: a unit of exactly eight opens expanded, with no
  // summary controls (SUMMARY_THRESHOLD = 8).
  // Given an eight-node unit,
  // When the canvas renders,
  // Then all eight cards are shown and neither «+N más» nor «Resumir» is offered.
  it('opens a region of exactly eight nodes expanded, without summary controls', () => {
    fixture.destroy();
    TestBed.resetTestingModule();
    fixture = mount([unitOf('eight', 'Ocho', 'O', 8)]);

    expect(region('eight').getAttribute('data-view')).toBe('expanded');
    expect(cards()).toHaveLength(8);
    expect(region('eight').querySelector('.region-more')).toBeNull();
  });
});

/**
 * Selection emphasis: selecting a node brings its incoming and outgoing relations forward and
 * dims the rest; selecting a relation focuses only that relation and its two ends. This is how
 * the teacher reads «what depends on what» in a dense map.
 */
describe('LearningMapCanvasComponent selection emphasis', () => {
  // A → E is a prerequisite, D → F a recommendation and E – F a hidden symmetric relation.
  const UNITS_EF: LearningMapUnit[] = [
    UNITS[0],
    { ...UNITS[1], nodes: [...UNITS[1].nodes, node('F', 'Defensa oral')] },
    UNITS[2],
  ];
  const RELATIONS: LearningMapRelation[] = [
    REQUIRES_A_E,
    relation('rel-1', 'D', 'F', {
      kind: 'info',
      lineStyle: 'dashed',
      label: 'Recomienda',
      sentence: '«Lectura extra» recomienda «Defensa oral»',
    }),
    relation('rel-2', 'E', 'F', {
      kind: 'info',
      lineStyle: 'dotted',
      directed: false,
      label: 'Relacionado (oculta)',
      sentence: '«Entrega final» se relaciona con «Defensa oral»',
      hidden: true,
    }),
  ];

  beforeEach(() => {
    fixture = mount(UNITS_EF, RELATIONS);
  });

  afterEach(() => TestBed.resetTestingModule());

  const emphasis = (): Record<string, string | null> =>
    Object.fromEntries(
      cards().map(item => [item.dataset['node'] ?? '', item.dataset['emphasis'] ?? null]),
    );

  // Rule: with nothing selected, nothing is emphasised or dimmed (component: focus = null).
  // Given no selection,
  // When the canvas renders,
  // Then every card and relation is «normal» and no region is dimmed.
  it('keeps everything at normal strength without a selection', () => {
    expect(new Set(Object.values(emphasis()))).toEqual(new Set(['normal']));
    expect(host().querySelectorAll('g.edge-group[data-emphasis="normal"]')).toHaveLength(1);
    expect(host().querySelectorAll('section.region.is-dimmed')).toHaveLength(0);
  });

  // Rule: selecting a node focuses it, its relations and the cards at their other ends, and dims
  // the rest; regions with nothing in focus dim too (component JSDoc).
  // Given the map,
  // When the page selects «Introducción»,
  // Then A and E are in focus, D and F dim, only A → E is focused, and only «Vacía» is dimmed.
  it('focuses the selected node with its relations and dims the rest', () => {
    setInput('selectedId', 'A');

    expect(emphasis()).toEqual({ A: 'focus', D: 'dim', E: 'focus', F: 'dim' });
    expect(edgeGroup('solid').getAttribute('data-emphasis')).toBe('focus');
    expect(host().querySelector('g.edge-group[data-style="dashed"]')).toBeNull();
    expect(host().querySelector('g.edge-group[data-style="dotted"]')).toBeNull();
    expect(region('u4').classList.contains('is-dimmed')).toBe(true);
    expect(region('u1').classList.contains('is-dimmed')).toBe(false);
    expect(region('u3').classList.contains('is-dimmed')).toBe(false);
  });

  // Rule: a focused prerequisite switches to the focus arrowhead (template: marker-end).
  // Given A → E drawn with the normal arrow,
  // When «Introducción» is selected,
  // Then A → E points with the focus arrow.
  it('switches the arrowhead of a focused relation', () => {
    const solid = (): string | null =>
      edgeGroup('solid').querySelector('path.edge')!.getAttribute('marker-end');
    expect(solid()).toBe('url(#lm-arrow-normal)');

    setInput('selectedId', 'A');

    expect(solid()).toBe('url(#lm-arrow-focus)');
  });

  // Rule: each card says in words whether it is on the selected path, except the selected card
  // itself (component: cardDescription «onPath»).
  // Given «Introducción» selected,
  // When the cards' descriptions are read,
  // Then «Entrega final» says it is on the path; A and the dimmed D do not.
  it('tells in words which cards are on the selected path', () => {
    const onPath = 'Forma parte del recorrido del nodo seleccionado';
    setInput('selectedId', 'A');

    expect(text(host().querySelector('#lm-desc-E'))).toContain(onPath);
    expect(text(host().querySelector('#lm-desc-A'))).not.toContain(onPath);
    expect(text(host().querySelector('#lm-desc-D'))).not.toContain(onPath);
  });

  // Rule: selecting a relation focuses only that relation and its two ends (component JSDoc).
  // Given the map,
  // When the page selects the recommendation D → F,
  // Then D and F are in focus, A and E dim, and only the dashed line is focused.
  it('focuses only the selected relation and its two ends', () => {
    setInput('selectedRelationKey', 'rel-1');

    expect(emphasis()).toEqual({ A: 'dim', D: 'focus', E: 'dim', F: 'focus' });
    expect(host().querySelector('g.edge-group[data-style="dashed"]')).toBeNull();
    expect(edgeGroup('solid').getAttribute('data-emphasis')).toBe('dim');
    expect(host().querySelector('g.edge-group[data-style="dotted"]')).toBeNull();
  });

  // Rule: a stale relation key (deleted meanwhile) must not dim the whole map (component: focus
  // returns null when the key is unknown).
  // Given the map,
  // When the page passes a relation key that no longer exists,
  // Then every card stays at normal strength.
  it('ignores a selected relation that no longer exists', () => {
    setInput('selectedRelationKey', 'gone');

    expect(new Set(Object.values(emphasis()))).toEqual(new Set(['normal']));
    expect(host().querySelectorAll('section.region.is-dimmed')).toHaveLength(0);
  });

  // Rule: below 60% zoom no relation label is drawn, but the selected relation always says what
  // it is (component: LABELS_NONE_BELOW and the «forced» label).
  // Given the map zoomed out to the 35% minimum,
  // When the page selects A → E,
  // Then the only label drawn is «Requiere», in focus.
  it('always labels the selected relation, even fully zoomed out', () => {
    const zoomOut = host().querySelector<HTMLButtonElement>('button[aria-label="Alejar"]')!;
    for (let step = 0; step < 8; step++) zoomOut.click();
    fixture.detectChanges();
    expect(text(host().querySelector('.zoom-value'))).toBe('35%');
    expect(host().querySelectorAll('.edge-label')).toHaveLength(0);

    setInput('selectedRelationKey', 'REQUIRES:A->E');

    const labels = Array.from(host().querySelectorAll<HTMLElement>('.edge-label'));
    expect(labels.map(label => text(label))).toEqual(['Requiere']);
    expect(labels[0].dataset['emphasis']).toBe('focus');
  });
});

/**
 * Relations as drawn lines: their style tells the type at a glance, their hit area is how the
 * teacher selects them, and pending lines show what is not saved yet. Arrows are a projection of
 * saved rules, so a wrong line here misleads the teacher about the course.
 */
describe('LearningMapCanvasComponent relations', () => {
  const UNITS_EF: LearningMapUnit[] = [
    UNITS[0],
    { ...UNITS[1], nodes: [...UNITS[1].nodes, node('F', 'Defensa oral')] },
  ];
  const RELATIONS: LearningMapRelation[] = [
    REQUIRES_A_E,
    relation('rel-1', 'D', 'F', {
      kind: 'info',
      lineStyle: 'dashed',
      label: 'Recomienda',
      sentence: '«Lectura extra» recomienda «Defensa oral»',
    }),
    relation('rel-2', 'E', 'F', {
      kind: 'info',
      lineStyle: 'dotted',
      directed: false,
      label: 'Relacionado (oculta)',
      sentence: '«Entrega final» se relaciona con «Defensa oral»',
      hidden: true,
    }),
  ];

  beforeEach(() => {
    fixture = mount(UNITS_EF, RELATIONS);
  });

  afterEach(() => TestBed.resetTestingModule());

  // Rule: only prerequisites are drawn; informational relations stay untouched in storage.
  // Given one relation of each type,
  // When the canvas renders,
  // Then the prerequisite has its arrowhead and informational relations are not drawn.
  it('draws prerequisite arrows but not informational relations', () => {
    const marker = (lineStyle: string): string | null =>
      edgeGroup(lineStyle).querySelector('path.edge')!.getAttribute('marker-end');

    expect(edgeGroup('solid').getAttribute('data-kind')).toBe('requires');
    expect(host().querySelector('g.edge-group[data-style="dashed"]')).toBeNull();
    expect(host().querySelector('g.edge-group[data-style="dotted"]')).toBeNull();
    expect(marker('solid')).toBe('url(#lm-arrow-normal)');
  });

  // Rule: informational relations, including hidden ones, are not shown in this editor.
  // Given the symmetric relation flagged hidden,
  // When the canvas renders,
  // Then the informational line is absent and the prerequisite stays visible.
  it('does not draw hidden informational relations', () => {
    expect(host().querySelector('g.edge-group[data-style="dotted"]')).toBeNull();
    expect(edgeGroup('solid').querySelector('path.edge')!.classList.contains('is-hidden')).toBe(
      false,
    );
  });

  // Rule: a line's wide hit area selects the relation and its tooltip reads it as a sentence
  // (template: edge-hit with <title>).
  // Given the prerequisite A → E,
  // When the teacher clicks its hit area,
  // Then `selectRelation` carries its key.
  it('selects a relation from its hit area, titled with its sentence', () => {
    const chosen = collect(fixture.componentInstance.selectRelation);

    clickSvg(hitArea('«Entrega final» requiere «Introducción»'));

    expect(chosen).toEqual(['REQUIRES:A->E']);
  });

  // Rule: pending relations are a plain dashed line from the source's right port to just before
  // the target's left port, outside the routing (learning-map-editor.md › What the map shows).
  // A link to a card that is not shown has nowhere to go and is skipped.
  // Given one pending link A → F and one towards an unknown node,
  // When the canvas renders,
  // Then one pending path joins A and F with the informational arrow and no routed line is added.
  it('draws pending links as separate lines between the two cards', () => {
    setInput('pendingLinks', [
      { from: 'A', to: 'F' },
      { from: 'A', to: 'ghost' },
    ]);
    const source = layout().nodes.get('A')!;
    const target = layout().nodes.get('F')!;

    const pending = host().querySelectorAll<SVGPathElement>('path.pending-link');
    expect(pending).toHaveLength(1);
    const numbers = (pending[0].getAttribute('d') ?? '')
      .split(/[\s,]+/)
      .filter(token => token !== '' && token !== 'M' && token !== 'C')
      .map(Number);
    expect(numbers.slice(0, 2)).toEqual([source.x + source.width, source.y + source.height / 2]);
    // ARROW_GAP (7 px) leaves room for the arrowhead before the target card.
    expect(numbers.slice(-2)).toEqual([target.x - 7, target.y + target.height / 2]);
    expect(pending[0].getAttribute('marker-end')).toBe('url(#lm-arrow-info)');
    expect(host().querySelectorAll('path.edge')).toHaveLength(1);
  });
});

/**
 * Grouped relations: when a region is summarised, several relations from its hidden cards would
 * otherwise draw a tangle towards the border. They are drawn once as «N relaciones», and choosing
 * that line opens the region so the teacher can see each one.
 */
describe('LearningMapCanvasComponent grouped relations', () => {
  // No prerequisite inside «Laboratorio» except B1 → B9, so the summary shows B1–B4 and hides
  // B5–B10. B6, B7 and B8 lead to «Examen» from hidden cards; B1 leads there from a shown one.
  const LAB = unitOf('lab', 'Laboratorio', 'B', 10);
  const EXAM: LearningMapUnit = {
    id: 'exam',
    name: 'Cierre',
    icon: '🏰',
    accent: 'gold',
    nodes: [node('X', 'Examen')],
  };
  const RELATIONS: LearningMapRelation[] = [
    relation('REQUIRES:B6->X', 'B6', 'X'),
    relation('REQUIRES:B7->X', 'B7', 'X'),
    relation('REQUIRES:B8->X', 'B8', 'X'),
    relation('REQUIRES:B1->X', 'B1', 'X'),
    relation('REQUIRES:B1->B9', 'B1', 'B9'),
  ];

  beforeEach(() => {
    fixture = mount([LAB, EXAM], RELATIONS);
  });

  afterEach(() => TestBed.resetTestingModule());

  const titles = (): string[] =>
    Array.from(host().querySelectorAll('path.edge-hit'))
      .map(path => text(path))
      .sort();

  // Rule: relations from hidden cards towards the same end are grouped into one line «N
  // relaciones»; a relation inside one region with a hidden end is not drawn at all
  // (learning-map-layout.md › Casos borde; component: drawn).
  // Given the summarised «Laboratorio»,
  // When the canvas renders,
  // Then there are two lines: «3 relaciones» from the region and «X requiere B1» from its card.
  it('groups relations from hidden cards into one line', () => {
    expect(cardIds()).toEqual(['B1', 'B2', 'B3', 'B4', 'X']);
    expect(host().querySelectorAll('path.edge')).toHaveLength(2);
    expect(titles()).toEqual(['3 relaciones', '«X» requiere «B1»']);
  });

  // Rule: choosing a grouped line expands the regions it stands for instead of selecting
  // (learning-map-editor.md › What the map shows).
  // Given the «3 relaciones» line,
  // When the teacher clicks it,
  // Then nothing is selected, «Laboratorio» expands and every relation gets its own line.
  it('expands the hidden region when the grouped line is chosen', () => {
    const chosen = collect(fixture.componentInstance.selectRelation);

    clickSvg(hitArea('3 relaciones'));

    expect(chosen).toEqual([]);
    expect(region('lab').getAttribute('data-view')).toBe('expanded');
    expect(regionCardIds('lab')).toHaveLength(10);
    expect(host().querySelectorAll('path.edge')).toHaveLength(5);
    expect(announcement()).toBe('Se expandieron las regiones para ver cada relación.');
  });

  // Rule: a group is in focus when any relation it stands for is selected, and the selected
  // relation always says what it is (component: drawn «forced» label).
  // Given the summarised map,
  // When the page selects B7 → X, which only exists inside the group,
  // Then the grouped line is focused and labelled «3 relaciones», and B1 → X is dimmed.
  it('focuses and labels the group of a selected hidden relation', () => {
    setInput('selectedRelationKey', 'REQUIRES:B7->X');

    const group = hitArea('3 relaciones').closest('g.edge-group')!;
    const single = hitArea('«X» requiere «B1»').closest('g.edge-group')!;
    expect(group.getAttribute('data-emphasis')).toBe('focus');
    expect(single.getAttribute('data-emphasis')).toBe('dim');
    expect(
      Array.from(host().querySelectorAll('.edge-label[data-emphasis="focus"]')).map(label =>
        text(label),
      ),
    ).toEqual(['3 relaciones']);
  });
});

describe('nested frame presentation', () => {
  const nested: LearningMapUnit[] = [
    { ...unitOf('root', 'Root', 'a', 0), depth: 0 },
    { ...unitOf('child', 'Child', 'b', 1), parentId: 'root', depth: 1 },
    { ...unitOf('other', 'Other', 'c', 1), depth: 0 },
  ];

  afterEach(() => TestBed.resetTestingModule());

  it('hides descendants when an ancestor is collapsed and restores them on expansion', () => {
    fixture = mount(nested, [relation('r', 'b1', 'c1')]);
    const toggle = region('root').querySelector<HTMLButtonElement>('.region-toggle')!;
    const changes = collect(fixture.componentInstance.collapseChanged);
    toggle.focus();
    clickButton(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle);
    expect(host().querySelector('[aria-labelledby="lm-region-child"]')).toBeNull();
    expect(changes.at(-1)).toContain('root');
    expect(announcement()).toContain('Root');
    clickButton(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(host().querySelector('[aria-labelledby="lm-region-child"]')).not.toBeNull();
  });

  it('projects an edge to the collapsed ancestor without changing its real endpoint', () => {
    fixture = mount(nested, [relation('r', 'b1', 'c1')]);
    const read = fixture.componentInstance as unknown as {
      drawn: () => {
        relation: LearningMapRelation;
        route: { points: readonly { x: number; y: number }[] };
      }[];
    };
    clickButton(region('root').querySelector<HTMLButtonElement>('.region-toggle')!);
    const projected = read.drawn()[0];
    expect(projected.relation.sourceId).toBe('b1');
    expect(projected.relation.targetId).toBe('c1');
    const box = layout().regions.get('root')!;
    const point = projected.route.points[0];
    expect(
      point.x === box.x ||
        point.x === box.x + box.width ||
        point.y === box.y ||
        point.y === box.y + box.height,
    ).toBe(true);
    clickButton(region('root').querySelector<HTMLButtonElement>('.region-toggle')!);
    expect(read.drawn()[0].relation.sourceId).toBe('b1');
  });

  it('uses the deepest frame as the section target, including collapsed frames', () => {
    fixture = mount(nested, [], { initiallyCollapsed: ['child'] });
    const rect = layout().regions.get('child')!;
    const canvas = fixture.componentInstance as unknown as {
      sectionAt: (point: { x: number; y: number }) => { id: string } | null;
    };
    expect(canvas.sectionAt({ x: rect.x + 8, y: rect.y + 8 })?.id).toBe('child');
  });
});

describe('typed edge endpoints', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('routes a section to a node with the same id using their distinct rectangles', () => {
    fixture = mount(
      [
        unitOf('same', 'Section', 'unused', 0),
        { ...unitOf('other', 'Other', 'unused', 0), nodes: [node('same', 'Node')] },
      ],
      [relation('mixed', 'same', 'same', { sourceKind: 'section', targetKind: 'node' })],
    );
    const read = fixture.componentInstance as unknown as {
      drawn: () => { route: { points: readonly { x: number; y: number }[] } }[];
    };
    const sectionBox = layout().regions.get('same')!;
    const nodeBox = layout().nodes.get('same')!;
    const points = read.drawn()[0].route.points;
    expect([sectionBox.x, sectionBox.x + sectionBox.width]).toContain(points[0].x);
    expect(
      Math.abs(points.at(-1)!.x - nodeBox.x) <= 7 ||
        Math.abs(points.at(-1)!.x - nodeBox.x - nodeBox.width) <= 7,
    ).toBe(true);
  });
});

describe('manual relation routing', () => {
  afterEach(() => {
    localStorage.removeItem('roadmap.visual-layout.edge-test.edges');
    TestBed.resetTestingModule();
  });

  it('exposes a keyboard handle only for an editable selected edge', () => {
    fixture = mount(UNITS, [REQUIRES_A_E], {
      manualEditing: true,
      manualLayoutKey: 'roadmap.visual-layout.edge-test',
      selectedRelationKey: REQUIRES_A_E.key,
    });
    const handle = host().querySelector<HTMLButtonElement>('.edge-move');
    expect(handle).not.toBeNull();
    const pathBefore = host().querySelector('path.edge')!.getAttribute('d');
    handle!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    fixture.detectChanges();
    expect(host().querySelector('path.edge')!.getAttribute('d')).not.toBe(pathBefore);
    expect(JSON.parse(localStorage.getItem('roadmap.visual-layout.edge-test.edges')!)).toEqual([
      [REQUIRES_A_E.key, { x: 0, y: -10 }],
    ]);
    setInput('manualEditing', false);
    expect(host().querySelector('.edge-move')).toBeNull();
  });

  it('keeps the relation attached when its region moves', () => {
    fixture = mount(UNITS, [REQUIRES_A_E], { manualEditing: true });
    const read = fixture.componentInstance as unknown as {
      drawn: () => { route: { points: readonly { x: number; y: number }[] } }[];
    };
    const before = read.drawn()[0].route.points[0];
    const handle = region('u1').querySelector<HTMLButtonElement>('.region-move')!;
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    const moved = layout().nodes.get('A')!;
    expect([moved.x, moved.x + moved.width]).toContain(read.drawn()[0].route.points[0].x);
    expect(read.drawn()[0].route.points[0].y).toBe(before.y);
  });

  it('rejects an edited route that would cross a node', () => {
    fixture = mount(UNITS, [REQUIRES_A_E], {
      manualEditing: true,
      selectedRelationKey: REQUIRES_A_E.key,
    });
    const before = host().querySelector('path.edge')!.getAttribute('d');
    const handle = host().querySelector<HTMLButtonElement>('.edge-move')!;
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    expect(host().querySelector('path.edge')!.getAttribute('d')).toBe(before);
    expect(host().querySelector('p.visually-hidden[aria-live="polite"]')?.textContent).toContain(
      'No se puede mover el recorrido',
    );
  });
});
