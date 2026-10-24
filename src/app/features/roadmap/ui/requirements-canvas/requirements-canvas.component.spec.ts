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

  function buttons(): HTMLButtonElement[] {
    return Array.from(host().querySelectorAll<HTMLButtonElement>('button.pick'));
  }

  it('draws every unit and its nodes, and says which ones are picked', () => {
    open(NODE_UNITS, ['a']);

    // Unit 1, its three nodes, unit 2 and its node.
    expect(buttons()).toHaveLength(6);
    expect(buttons()[1].getAttribute('aria-pressed')).toBe('true');
    expect(buttons()[1].textContent).toContain('✓');
  });

  it('offers another unit and its nodes as prerequisites, without an order restriction', () => {
    const component = open(NODE_UNITS);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    expect(buttons()[4].getAttribute('aria-disabled')).toBeNull();
    expect(buttons()[5].getAttribute('aria-disabled')).toBeNull();
    buttons()[4].click();
    buttons()[5].click();

    expect(picked).toEqual([
      { id: 'u2', name: 'Unidad 2', selected: true },
      { id: 'd', name: 'D', selected: true },
    ]);
  });

  it('explains an optional node and refuses the click without picking it', () => {
    const component = open(NODE_UNITS);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    expect(buttons()[2].getAttribute('aria-disabled')).toBe('true');
    expect(buttons()[2].textContent).toContain(
      'Es opcional: puede tener reglas, pero no puede bloquear a otro elemento',
    );

    buttons()[2].click();

    expect(picked).toEqual([]);
  });

  it('explains the owner itself and its own unit, and refuses the click', () => {
    open(NODE_UNITS);
    const picked: RequirementPick[] = [];
    fixture.componentInstance.toggled.subscribe(value => picked.push(value));

    expect(buttons()[0].getAttribute('aria-disabled')).toBe('true');
    expect(buttons()[0].textContent).toContain(
      'Es esta unidad: no puede ser su propio prerrequisito',
    );
    expect(buttons()[3].getAttribute('aria-disabled')).toBe('true');
    expect(buttons()[3].textContent).toContain('Es este mismo: no puede ser prerrequisito');

    buttons()[0].click();
    buttons()[3].click();

    expect(picked).toEqual([]);
  });

  it('keeps a blocked target focusable but never shows it as picked', () => {
    open(NODE_UNITS, ['b']);
    const blocked = buttons()[2];

    blocked.focus();

    expect(document.activeElement).toBe(blocked);
    expect(blocked.disabled).toBe(false);
    expect(blocked.getAttribute('aria-pressed')).toBeNull();
    expect(blocked.textContent).not.toContain('✓');
  });

  it('emits a pick for an eligible node', () => {
    const component = open(NODE_UNITS);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    buttons()[1].click();

    expect(picked).toEqual([{ id: 'a', name: 'A', selected: true }]);
  });

  it('adds with Ctrl+click without unmarking what was already picked', () => {
    const component = open(NODE_UNITS, ['a']);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    buttons()[4].dispatchEvent(new MouseEvent('click', { ctrlKey: true, bubbles: true }));

    expect(picked).toEqual([{ id: 'u2', name: 'Unidad 2', selected: true, additive: true }]);

    // Ctrl+click on something already marked asks for nothing: the gesture only adds.
    picked.length = 0;
    buttons()[1].dispatchEvent(new MouseEvent('click', { ctrlKey: true, bubbles: true }));

    expect(picked).toEqual([]);
  });

  it('explains a unit that holds the owner and refuses the click', () => {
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

    expect(buttons()[0].getAttribute('aria-disabled')).toBe('true');
    expect(buttons()[0].textContent).toContain('Es un elemento que contiene a este');

    buttons()[0].click();

    expect(picked).toEqual([]);
  });

  it('moves the focus with the arrow keys along the buttons', () => {
    open(NODE_UNITS);
    const canvas = host().querySelector<HTMLElement>('.canvas')!;

    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();

    expect(document.activeElement).toBe(buttons()[1]);
  });

  it('refuses the owner unit and the nodes inside it, and offers the other units', () => {
    const component = open(UNIT_UNITS, ['u1']);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    // u1 + n a + u2 + own + u3 + d
    expect(buttons()).toHaveLength(6);
    expect(buttons()[0].getAttribute('aria-pressed')).toBe('true');
    expect(buttons()[2].getAttribute('aria-disabled')).toBe('true');
    expect(buttons()[2].textContent).toContain(
      'Es esta unidad: no puede ser su propio prerrequisito',
    );
    expect(buttons()[3].getAttribute('aria-disabled')).toBe('true');
    expect(buttons()[3].textContent).toContain(
      'Pertenece a esta unidad: no puede ser su propio prerrequisito',
    );
    expect(buttons()[4].getAttribute('aria-disabled')).toBeNull();

    buttons()[2].click();
    buttons()[3].click();
    buttons()[4].click();

    expect(picked).toEqual([{ id: 'u3', name: 'Unidad 3', selected: true }]);
  });
});
