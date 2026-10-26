import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  LearningMapCanvasComponent,
  type LearningMapConnection,
  type LearningMapNode,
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

describe('LearningMapCanvasComponent', () => {
  let fixture: ComponentFixture<LearningMapCanvasComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(LearningMapCanvasComponent);
    fixture.componentRef.setInput('units', UNITS);
    fixture.componentRef.setInput('relations', [
      {
        key: 'REQUIRES:A->E',
        sourceId: 'A',
        targetId: 'E',
        kind: 'requires',
        lineStyle: 'solid',
        directed: true,
        label: 'Requiere',
        sentence: '«Entrega final» requiere «Introducción»',
        hidden: false,
      },
    ]);
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const cards = (): HTMLButtonElement[] =>
    Array.from(host().querySelectorAll<HTMLButtonElement>('button[data-node]'));

  it('draws every unit as a region, empty ones compact, with compact cards', () => {
    const text = host().textContent ?? '';

    expect(host().querySelectorAll('section.region')).toHaveLength(3);
    expect(text).toContain('Vacía');
    expect(text).toContain('+ Agregar primer nodo');
    expect(cards().map(card => card.dataset['node'])).toEqual(['A', 'D', 'E']);
    expect(text).toContain('sin guardar');
    expect(text).toContain('opcional');
  });

  it('routes the relation between the cards', () => {
    expect(host().querySelectorAll('path.edge')).toHaveLength(1);
  });

  it('emits the selected node and marks it pressed', () => {
    const selected: string[] = [];
    fixture.componentInstance.selectNode.subscribe(id => selected.push(id));

    cards()[2].click();
    fixture.componentRef.setInput('selectedId', 'E');
    fixture.detectChanges();

    expect(selected).toEqual(['E']);
    expect(cards()[2].getAttribute('aria-pressed')).toBe('true');
  });

  it('picks a source then a target in connect mode, and Escape cancels', () => {
    const connections: LearningMapConnection[] = [];
    fixture.componentInstance.connect.subscribe(value => connections.push(value));
    fixture.componentRef.setInput('connectMode', true);
    fixture.detectChanges();

    cards()[0].click();
    fixture.detectChanges();
    expect(host().textContent).toContain('Origen de la relación');
    cards()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    cards()[0].click();
    cards()[2].click();

    expect(connections).toEqual([{ from: 'A', to: 'E' }]);
  });

  it('collapses a region and says so with aria-expanded', () => {
    const toggle = host().querySelector<HTMLButtonElement>('section.region .region-toggle')!;

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(cards().map(card => card.dataset['node'])).toEqual(['E']);
  });
});
