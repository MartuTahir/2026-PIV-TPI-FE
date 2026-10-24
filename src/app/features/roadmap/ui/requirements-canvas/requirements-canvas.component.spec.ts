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
    self: false,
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
  {
    id: 'u3',
    name: 'Unidad 3',
    order: 2,
    eligible: false,
    self: false,
    nodeNames: ['D'],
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

  function buttons(): HTMLButtonElement[] {
    return Array.from(host().querySelectorAll<HTMLButtonElement>('button.pick'));
  }

  it('draws the nodes of the unit and says which ones are picked', () => {
    open('node', NODE_UNITS, ['a']);

    expect(buttons()).toHaveLength(3);
    expect(buttons()[0].getAttribute('aria-pressed')).toBe('true');
    expect(buttons()[1].getAttribute('aria-pressed')).toBe('false');
    expect(buttons()[0].textContent).toContain('A');
    expect(buttons()[0].textContent).toContain('✓');
  });

  it('explains a node that comes after the owner and refuses the click without picking it', () => {
    const component = open('node', NODE_UNITS);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    expect(buttons()[1].getAttribute('aria-disabled')).toBe('true');
    expect(buttons()[1].textContent).toContain('Va después: no puede ser prerrequisito');

    buttons()[1].click();

    expect(picked).toEqual([]);
  });

  it('explains the owner itself and refuses the click without picking it', () => {
    const component = open('node', NODE_UNITS);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    expect(buttons()[2].getAttribute('aria-disabled')).toBe('true');
    expect(buttons()[2].textContent).toContain('Es este mismo: no puede ser prerrequisito');

    buttons()[2].click();

    expect(picked).toEqual([]);
  });

  it('keeps a blocked target focusable but never shows it as picked', () => {
    open('node', NODE_UNITS, ['b']);
    const blocked = buttons()[1];

    blocked.focus();

    expect(document.activeElement).toBe(blocked);
    expect(blocked.disabled).toBe(false);
    expect(blocked.getAttribute('aria-pressed')).toBeNull();
    expect(blocked.textContent).not.toContain('✓');
  });

  it('does nothing when a blocked target receives Enter or Space', () => {
    const component = open('node', NODE_UNITS);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    for (const key of ['Enter', ' ']) {
      buttons()[1].dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      buttons()[1].dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    }

    expect(picked).toEqual([]);
    expect(buttons()[1].getAttribute('aria-pressed')).toBeNull();
  });

  it('emits a pick for an eligible node', () => {
    const component = open('node', NODE_UNITS);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    buttons()[0].click();

    expect(picked).toEqual([{ id: 'a', name: 'A', selected: true }]);
  });

  it('moves the focus with the arrow keys along the buttons', () => {
    open('node', NODE_UNITS);
    const canvas = host().querySelector<HTMLElement>('.canvas')!;

    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();

    expect(document.activeElement).toBe(buttons()[1]);
  });

  it('explains the owner unit and the units after it, and draws one target per unit', () => {
    const component = open('section', UNIT_UNITS, ['u1']);
    const picked: RequirementPick[] = [];
    component.toggled.subscribe(value => picked.push(value));

    expect(buttons()).toHaveLength(3);
    expect(buttons()[0].getAttribute('aria-pressed')).toBe('true');
    expect(buttons()[1].getAttribute('aria-disabled')).toBe('true');
    expect(buttons()[1].textContent).toContain('Unidad 2');
    expect(buttons()[1].textContent).toContain(
      'Es esta unidad: no puede ser su propio prerrequisito',
    );
    expect(buttons()[2].textContent).toContain(
      'Va después: solo las unidades anteriores pueden ser prerrequisito',
    );

    buttons()[1].click();
    buttons()[2].click();

    expect(picked).toEqual([]);
  });
});
