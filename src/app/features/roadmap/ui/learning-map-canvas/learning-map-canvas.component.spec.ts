import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  LearningMapCanvasComponent,
  type LearningMapConnection,
  type LearningMapUnit,
} from './learning-map-canvas.component';

const UNITS: LearningMapUnit[] = [
  {
    id: 'u1',
    name: 'Fundamentos',
    nodes: [
      {
        id: 'A',
        name: 'Introducción',
        typeLabel: 'Desafío teórico',
        optional: false,
        summary: '',
        draft: false,
      },
      {
        id: 'D',
        name: 'Lectura extra',
        typeLabel: 'Contenido',
        optional: true,
        summary: '',
        draft: false,
      },
    ],
  },
  {
    id: 'u3',
    name: 'Proyecto',
    nodes: [
      {
        id: 'E',
        name: 'Entrega final',
        typeLabel: 'Desafío práctico',
        optional: false,
        summary: 'Introducción · ≥ 200 XP',
        draft: true,
      },
    ],
  },
  { id: 'u4', name: 'Vacía', nodes: [] },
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
        hidden: false,
      },
    ]);
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const cards = (): HTMLButtonElement[] =>
    Array.from(host().querySelectorAll<HTMLButtonElement>('button[data-node]'));

  it('draws every unit as a band, empty ones included, with the cards and their rule', () => {
    const text = host().textContent ?? '';

    expect(host().querySelectorAll('section.unit')).toHaveLength(3);
    expect(text).toContain('Vacía');
    expect(text).toContain('Sin nodos todavía.');
    expect(cards().map(card => card.dataset['node'])).toEqual(['A', 'D', 'E']);
    expect(text).toContain('Introducción · ≥ 200 XP');
    expect(text).toContain('sin guardar');
    expect(text).toContain('opcional');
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

  it('collapses a unit without losing its cards and says so with aria-expanded', () => {
    const toggle = host().querySelector<HTMLButtonElement>('#lm-unit-u1')!;

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(cards().map(card => card.dataset['node'])).toEqual(['E']);

    toggle.click();
    fixture.detectChanges();
    expect(cards()).toHaveLength(3);
  });

  it('moves focus between cards with the arrow keys', () => {
    cards()[0].focus();
    cards()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));

    expect(document.activeElement).toBe(cards()[1]);
  });
});
