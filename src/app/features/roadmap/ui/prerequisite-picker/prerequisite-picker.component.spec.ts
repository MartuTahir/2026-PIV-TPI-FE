import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  PrerequisitePickerComponent,
  type PrerequisiteUnit,
} from './prerequisite-picker.component';

const UNITS: PrerequisiteUnit[] = [
  {
    id: 'u1',
    name: 'Unidad 1',
    leaves: [
      { id: 'a', name: 'Nodo A', blocked: false },
      { id: 'b', name: 'Nodo B', blocked: false },
    ],
  },
  {
    id: 'u2',
    name: 'Unidad 2',
    leaves: [{ id: 'c', name: 'Nodo C', blocked: false }],
  },
];

describe('PrerequisitePickerComponent', () => {
  let fixture: ComponentFixture<PrerequisitePickerComponent> | undefined;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  // The keyboard test reads `document.activeElement`, which only works on an attached element.
  afterEach(() => {
    const element = fixture?.nativeElement as HTMLElement | undefined;
    element?.remove();
    fixture = undefined;
  });

  function create(units: PrerequisiteUnit[], selected: string[] = []): void {
    fixture = TestBed.createComponent(PrerequisitePickerComponent);
    fixture.componentRef.setInput('units', units);
    fixture.componentRef.setInput('selected', selected);
    fixture.componentRef.setInput('label', 'Nodos que pueden ser prerrequisito');
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
  }

  function open(selected: string[] = []): PrerequisitePickerComponent {
    create(UNITS, selected);
    return fixture!.componentInstance;
  }

  function host(): HTMLElement {
    return fixture!.nativeElement as HTMLElement;
  }

  function folds(): HTMLElement[] {
    return Array.from(host().querySelectorAll<HTMLElement>('.unit-open'));
  }

  function leafOf(name: string): HTMLElement {
    const found = Array.from(host().querySelectorAll<HTMLElement>('.leaf')).find(button =>
      button.textContent?.includes(name),
    );
    if (!found) throw new Error(`No leaf for ${name}`);
    return found;
  }

  /** A pointer click: the browser sends `detail >= 1`, a keyboard activation sends `detail` 0. */
  function pointerClick(element: HTMLElement, modifiers: MouseEventInit = {}): void {
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...modifiers }),
    );
  }

  it('folds and unfolds a unit on a plain click, without picking anything', () => {
    const component = open();
    const picked: string[] = [];
    component.picked.subscribe(id => picked.push(id));
    component.toggled.subscribe(id => picked.push(id));

    const fold = folds()[0];
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(leafOf('Nodo A')).toBeTruthy();

    pointerClick(fold);
    fixture!.detectChanges();

    expect(folds()[0].getAttribute('aria-expanded')).toBe('false');
    expect(folds()[0].textContent).toContain('Cerrada');
    expect(host().querySelectorAll('.leaf')).toHaveLength(1);
    expect(picked).toEqual([]);
  });

  it('picks only that node on a plain click and adds another one with Ctrl + click', () => {
    const component = open(['a']);
    const picked: string[] = [];
    const toggled: string[] = [];
    component.picked.subscribe(id => picked.push(id));
    component.toggled.subscribe(id => toggled.push(id));

    pointerClick(leafOf('Nodo B'));
    pointerClick(leafOf('Nodo A'), { ctrlKey: true });

    expect(picked).toEqual(['b']);
    expect(toggled).toEqual(['a']);
  });

  it('picks like Ctrl + click when the row is activated with the keyboard', () => {
    const component = open();
    const picked: string[] = [];
    const toggled: string[] = [];
    component.picked.subscribe(id => picked.push(id));
    component.toggled.subscribe(id => toggled.push(id));

    // A button activated with Enter or Space sends a click with `detail` 0.
    leafOf('Nodo A').click();

    expect(toggled).toEqual(['a']);
    expect(picked).toEqual([]);
  });

  it('shows the place in the rule, the tick and the picked state of a chosen node', () => {
    open(['b', 'a']);

    const second = leafOf('Nodo A');
    expect(second.getAttribute('aria-pressed')).toBe('true');
    expect(second.classList.contains('picked')).toBe(true);
    expect(second.textContent).toContain('2');
    expect(second.getAttribute('aria-label')).toContain('prerrequisito 2');

    const untouched = leafOf('Nodo C');
    expect(untouched.getAttribute('aria-pressed')).toBe('false');
    expect(untouched.classList.contains('picked')).toBe(false);
  });

  it('picks or drops a whole unit from its own button, saying how many nodes it holds', () => {
    const component = open();
    const units: PrerequisiteUnit[] = [];
    component.unitToggled.subscribe(unit => units.push(unit));

    host().querySelector<HTMLElement>('.unit-toggle')?.click();

    expect(units.map(unit => unit.id)).toEqual(['u1']);
    expect(units[0].leaves).toHaveLength(2);
  });

  it('reports the whole unit with Ctrl + click on its header, and folds it without the modifier', () => {
    const component = open();
    const units: string[] = [];
    component.unitToggled.subscribe(unit => units.push(unit.id));

    pointerClick(folds()[0], { metaKey: true });
    fixture!.detectChanges();

    expect(units).toEqual(['u1']);
    expect(folds()[0].getAttribute('aria-expanded')).toBe('true');
  });

  it('drops the pick on Esc', () => {
    const component = open(['a']);
    let cleared = 0;
    component.cleared.subscribe(() => (cleared += 1));

    host()
      .querySelector('.tree')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(cleared).toBe(1);
  });

  it('walks the rows with the arrow keys', () => {
    open(['a']);

    const rows = Array.from(
      host().querySelectorAll<HTMLElement>('[data-prerequisite-row]:not([disabled])'),
    );
    expect(rows.length).toBeGreaterThan(1);
    rows[0].focus();

    rows[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(rows[1]);

    rows[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).toBe(rows[rows.length - 1]);
  });

  it('shows a blocked node with the reason and never picks it', () => {
    create([{ id: 'u1', name: 'Unidad 1', leaves: [{ id: 'x', name: 'Nodo X', blocked: true }] }]);
    const component = fixture!.componentInstance;
    const picked: string[] = [];
    component.picked.subscribe(id => picked.push(id));
    component.toggled.subscribe(id => picked.push(id));

    const blocked = leafOf('Nodo X');
    expect((blocked as HTMLButtonElement).disabled).toBe(true);
    expect(blocked.textContent).toContain('cerraría un ciclo');

    blocked.click();

    expect(picked).toEqual([]);
  });
});
