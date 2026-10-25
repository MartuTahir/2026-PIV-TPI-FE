import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { RequirementUnit } from '../../domain/requirement-picker';
import { RequirementsCanvasComponent, type RequirementPick } from './requirements-canvas.component';

const NODE_UNITS: RequirementUnit[] = [
  {
    id: 'u1',
    name: 'Unidad 1',
    order: 0,
    eligible: false,
    nodeNames: ['A', 'B', 'Este'],
    items: [
      { id: 'a', name: 'A', eligible: true, self: false, index: 0 },
      { id: 'b', name: 'B', eligible: false, self: false, index: 1 },
      { id: 'c', name: 'Este', eligible: false, self: true, index: 2 },
    ],
  },
];

const UNIT_UNITS: RequirementUnit[] = [
  {
    id: 'u1',
    name: 'Unidad 1',
    order: 0,
    eligible: true,
    nodeNames: ['A', 'B'],
    items: [],
  },
  {
    id: 'u2',
    name: 'Unidad 2',
    order: 1,
    eligible: false,
    self: true,
    nodeNames: ['C'],
    items: [],
  },
];

describe('RequirementsCanvasComponent', () => {
  let fixture: ComponentFixture<RequirementsCanvasComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  function open(
    mode: 'node' | 'section',
    units: RequirementUnit[],
    selected: string[] = [],
  ): RequirementsCanvasComponent {
    fixture = TestBed.createComponent(RequirementsCanvasComponent);
    fixture.componentRef.setInput('mode', mode);
    fixture.componentRef.setInput('units', units);
    fixture.componentRef.setInput('selected', selected);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  /** The kit check boxes, in reading order. */
  function boxes(): HTMLElement[] {
    return Array.from(host().querySelectorAll<HTMLElement>('generic-checkbox'));
  }

  function inputs(): HTMLInputElement[] {
    return Array.from(host().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
  }

  it('draws the nodes of the unit and says which ones are picked', () => {
    open('node', NODE_UNITS, ['a']);

    expect(inputs()).toHaveLength(1);
    expect(inputs()[0].checked).toBe(true);
    expect(boxes()[0].textContent).toContain('A');
  });

  it('heads each card with its unit and hangs the nodes below it in a node rule', () => {
    open('node', NODE_UNITS);

    const card = host().querySelector<HTMLElement>('.unit')!;
    expect(card.querySelector('.unit-name')?.textContent).toContain('Unidad 1');
    // The unit is only the heading: its pickable nodes are boxes, the others are read-only text.
    expect(card.querySelectorAll('.nodes generic-checkbox')).toHaveLength(1);
    expect(card.querySelectorAll('.nodes .unavailable')).toHaveLength(2);
  });

  it('says why a node that comes after the owner cannot be picked, without a disabled box', () => {
    const component = open('node', NODE_UNITS);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    const unavailable = [...host().querySelectorAll<HTMLElement>('.nodes .unavailable')];
    expect(unavailable).toHaveLength(2);
    expect(unavailable[0].textContent).toContain('B');
    expect(unavailable[0].textContent).toContain('Va después');
    expect(unavailable[1].textContent).toContain('Este');
    expect(unavailable[1].textContent).toContain('Es este mismo');
    // No control to toggle: the rule can never change from here.
    expect(inputs()).toHaveLength(1);

    unavailable[0].click();

    expect(picked).toEqual([]);
  });

  it('emits a pick for an eligible node', () => {
    const component = open('node', NODE_UNITS);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    inputs()[0].click();

    expect(picked).toEqual([{ id: 'a', name: 'A', selected: true }]);
  });

  it('draws one box per eligible unit and explains the rest as text', () => {
    open('section', UNIT_UNITS, ['u1']);

    expect(inputs()).toHaveLength(1);
    expect(inputs()[0].checked).toBe(true);
    expect(boxes()[0].textContent).toContain('Toda la unidad');
    const unavailable = host().querySelector<HTMLElement>('.unavailable');
    expect(unavailable?.textContent).toContain('Unidad 2');
    expect(unavailable?.textContent).toContain('Es este mismo');
  });
});
