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
    self: true,
    nodeNames: ['A', 'Opcional', 'Este'],
    items: [
      {
        id: 'a',
        name: 'A',
        eligible: true,
        self: false,
        optional: false,
        ownUnit: false,
        index: 0,
      },
      {
        id: 'b',
        name: 'Opcional',
        eligible: false,
        self: false,
        optional: true,
        ownUnit: false,
        index: 1,
      },
      {
        id: 'c',
        name: 'Este',
        eligible: false,
        self: true,
        optional: false,
        ownUnit: false,
        index: 2,
      },
    ],
  },
  {
    id: 'u2',
    name: 'Unidad 2',
    order: 1,
    eligible: true,
    self: false,
    nodeNames: ['D'],
    items: [
      {
        id: 'd',
        name: 'D',
        eligible: true,
        self: false,
        optional: false,
        ownUnit: false,
        index: 0,
      },
    ],
  },
];

const UNIT_UNITS: RequirementUnit[] = [
  {
    id: 'u1',
    name: 'Unidad 1',
    order: 0,
    eligible: true,
    self: false,
    nodeNames: ['A'],
    items: [
      {
        id: 'a',
        name: 'A',
        eligible: true,
        self: false,
        optional: false,
        ownUnit: false,
        index: 0,
      },
    ],
  },
  {
    id: 'u2',
    name: 'Unidad 2',
    order: 1,
    eligible: false,
    self: true,
    nodeNames: ['Propio'],
    items: [
      {
        id: 'own',
        name: 'Propio',
        eligible: false,
        self: false,
        optional: false,
        ownUnit: true,
        index: 0,
      },
    ],
  },
  {
    id: 'u3',
    name: 'Unidad 3',
    order: 2,
    eligible: true,
    self: false,
    nodeNames: ['D'],
    items: [
      {
        id: 'd',
        name: 'D',
        eligible: true,
        self: false,
        optional: false,
        ownUnit: false,
        index: 0,
      },
    ],
  },
];

describe('RequirementsCanvasComponent', () => {
  let fixture: ComponentFixture<RequirementsCanvasComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  function open(units: RequirementUnit[], selected: string[] = []): RequirementsCanvasComponent {
    fixture = TestBed.createComponent(RequirementsCanvasComponent);
    fixture.componentRef.setInput('units', units);
    fixture.componentRef.setInput('selected', selected);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  /** The kit check boxes, in reading order: each unit, then its nodes. */
  function boxes(): HTMLElement[] {
    return Array.from(host().querySelectorAll<HTMLElement>('generic-checkbox'));
  }

  function inputs(): HTMLInputElement[] {
    return Array.from(host().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
  }

  it('draws every unit and its nodes, and says which ones are picked', () => {
    open(NODE_UNITS, ['a']);

    // Unit 1, its three nodes, unit 2 and its node.
    expect(inputs()).toHaveLength(6);
    expect(inputs()[1].checked).toBe(true);
    expect(inputs()[0].checked).toBe(false);
  });

  it('leads each unit card with the whole unit and hangs its nodes below it', () => {
    open(NODE_UNITS);

    const cards = Array.from(host().querySelectorAll<HTMLElement>('.unit'));
    expect(cards).toHaveLength(2);
    // The unit box says it means the whole unit, unlike a node box.
    expect(cards[1].querySelector('.unit-row')?.textContent).toContain('Unidad 2');
    expect(cards[1].querySelector('.unit-row')?.textContent).toContain('Toda la unidad');
    expect(cards[1].querySelector('.nodes')?.textContent).toContain('D');
    expect(cards[1].querySelector('.nodes')?.textContent).not.toContain('Toda la unidad');
  });

  it('offers another unit and its nodes as prerequisites, without an order restriction', () => {
    const component = open(NODE_UNITS);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    expect(inputs()[4].disabled).toBe(false);
    expect(inputs()[5].disabled).toBe(false);
    inputs()[4].click();
    inputs()[5].click();

    expect(picked).toEqual([
      { id: 'u2', name: 'Unidad 2', selected: true },
      { id: 'd', name: 'D', selected: true },
    ]);
  });

  it('marks several elements without a modifier key: each box changes only its own', () => {
    const component = open(NODE_UNITS, ['a']);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    inputs()[5].click();
    inputs()[1].click();

    expect(picked).toEqual([
      { id: 'd', name: 'D', selected: true },
      { id: 'a', name: 'A', selected: false },
    ]);
  });

  it('explains an optional node and does not let it be picked', () => {
    const component = open(NODE_UNITS);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    expect(inputs()[2].disabled).toBe(true);
    expect(boxes()[2].textContent).toContain(
      'Es opcional: puede tener reglas, pero no puede bloquear a otro elemento',
    );

    inputs()[2].click();

    expect(picked).toEqual([]);
  });

  it('explains the owner itself and its own unit, and does not let them be picked', () => {
    open(NODE_UNITS);
    const picked: RequirementPick[] = [];
    fixture.componentInstance.toggled.subscribe(value => picked.push(value));

    expect(inputs()[0].disabled).toBe(true);
    expect(boxes()[0].textContent).toContain(
      'Es esta unidad: no puede ser su propio prerrequisito',
    );
    expect(inputs()[3].disabled).toBe(true);
    expect(boxes()[3].textContent).toContain('Es este mismo: no puede ser prerrequisito');

    inputs()[0].click();
    inputs()[3].click();

    expect(picked).toEqual([]);
  });

  it('never shows a blocked target as picked, even if the rule names it', () => {
    open(NODE_UNITS, ['b']);

    expect(inputs()[2].disabled).toBe(true);
    expect(inputs()[2].checked).toBe(false);
  });

  it('emits a pick for an eligible node', () => {
    const component = open(NODE_UNITS);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    inputs()[1].click();

    expect(picked).toEqual([{ id: 'a', name: 'A', selected: true }]);
  });

  it('explains a unit that holds the owner and does not let it be picked', () => {
    open([
      {
        id: 'parent',
        name: 'Unidad contenedora',
        order: 0,
        eligible: false,
        self: false,
        ancestor: true,
        nodeNames: [],
        items: [],
      },
    ]);
    const picked: RequirementPick[] = [];
    fixture.componentInstance.toggled.subscribe(value => picked.push(value));

    expect(inputs()[0].disabled).toBe(true);
    expect(boxes()[0].textContent).toContain('Es un elemento que contiene a este');

    inputs()[0].click();

    expect(picked).toEqual([]);
  });

  it('refuses the owner unit and the nodes inside it, and offers the other units', () => {
    const component = open(UNIT_UNITS, ['u1']);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    // u1 + n a + u2 + own + u3 + d
    expect(inputs()).toHaveLength(6);
    expect(inputs()[0].checked).toBe(true);
    expect(inputs()[2].disabled).toBe(true);
    expect(boxes()[2].textContent).toContain(
      'Es esta unidad: no puede ser su propio prerrequisito',
    );
    expect(inputs()[3].disabled).toBe(true);
    expect(boxes()[3].textContent).toContain(
      'Pertenece a esta unidad: no puede ser su propio prerrequisito',
    );
    expect(inputs()[4].disabled).toBe(false);

    inputs()[2].click();
    inputs()[3].click();
    inputs()[4].click();

    expect(picked).toEqual([{ id: 'u3', name: 'Unidad 3', selected: true }]);
  });
});
