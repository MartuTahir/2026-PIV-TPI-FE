import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { PrerequisiteSection } from '../../domain/prerequisite-options';
import { PrerequisitePickerComponent } from './prerequisite-picker.component';

const SECTIONS: PrerequisiteSection[] = [
  {
    element: { id: 'u1', kind: 'section', name: 'Unidad 1', path: '', blocked: false },
    nodes: [
      { id: 'a', kind: 'node', name: 'Nodo A', path: '', blocked: false },
      { id: 'b', kind: 'node', name: 'Nodo B', path: '', blocked: false },
    ],
    sections: [
      {
        element: { id: 'z1', kind: 'section', name: 'Zona 1', path: 'Unidad 1', blocked: false },
        nodes: [{ id: 'c', kind: 'node', name: 'Nodo C', path: '', blocked: false }],
        sections: [],
      },
    ],
  },
  {
    element: { id: 'u2', kind: 'section', name: 'Unidad 2', path: '', blocked: false },
    nodes: [{ id: 'd', kind: 'node', name: 'Nodo D', path: '', blocked: false }],
    sections: [],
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

  function create(
    sections: PrerequisiteSection[],
    selected: string[] = [],
    selecting = true,
  ): void {
    fixture = TestBed.createComponent(PrerequisitePickerComponent);
    fixture.componentRef.setInput('sections', sections);
    fixture.componentRef.setInput('selected', selected);
    fixture.componentRef.setInput('selecting', selecting);
    fixture.componentRef.setInput('label', 'Elementos que pueden ser prerrequisito');
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
  }

  function open(selected: string[] = [], sections: PrerequisiteSection[] = SECTIONS): void {
    create(sections, selected);
  }

  function host(): HTMLElement {
    return fixture!.nativeElement as HTMLElement;
  }

  function rowOf(name: string): HTMLElement {
    const found = Array.from(host().querySelectorAll<HTMLElement>('.row')).find(row =>
      row.textContent?.includes(name),
    );
    if (!found) throw new Error(`No row for ${name}`);
    return found;
  }

  function rows(): HTMLElement[] {
    return Array.from(host().querySelectorAll<HTMLElement>('.row'));
  }

  /** A pointer click: the browser sends `detail >= 1`, a keyboard activation sends `detail` 0. */
  function pointerClick(element: HTMLElement, modifiers: MouseEventInit = {}): void {
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...modifiers }),
    );
  }

  it('reads the whole course in course order, sections and subsections included', () => {
    create(SECTIONS, [], false);

    expect(rows().map(row => row.textContent?.trim())).toEqual([
      expect.stringContaining('Unidad 1'),
      expect.stringContaining('Nodo A'),
      expect.stringContaining('Nodo B'),
      expect.stringContaining('Zona 1'),
      expect.stringContaining('Nodo C'),
      expect.stringContaining('Unidad 2'),
      expect.stringContaining('Nodo D'),
    ]);
    expect(rowOf('Zona 1').textContent).toContain('Subsección');
    expect(rowOf('Unidad 2').textContent).toContain('Unidad');
  });

  it('does not pick nor fold anything while the selection mode is off', () => {
    create(SECTIONS, ['a'], false);
    const toggled: string[] = [];
    fixture!.componentInstance.toggled.subscribe(id => toggled.push(id));

    // Read-only rows are not buttons, so the list offers nothing to activate.
    expect(host().querySelectorAll('[data-prerequisite-row]').length).toBe(0);

    pointerClick(rowOf('Nodo B'));
    pointerClick(rowOf('Unidad 1'));

    expect(toggled).toEqual([]);
    expect(rowOf('Nodo C')).toBeTruthy();
  });

  it('folds a section on a plain click while selecting, without picking it', () => {
    open();
    const toggled: string[] = [];
    fixture!.componentInstance.toggled.subscribe(id => toggled.push(id));

    const unit = rowOf('Unidad 1');
    expect(unit.getAttribute('aria-expanded')).toBe('true');
    expect(rows().length).toBe(7);

    pointerClick(unit);
    fixture!.detectChanges();

    expect(rowOf('Unidad 1').getAttribute('aria-expanded')).toBe('false');
    expect(rows().map(row => row.textContent?.trim())).toEqual([
      expect.stringContaining('Unidad 1'),
      expect.stringContaining('Unidad 2'),
      expect.stringContaining('Nodo D'),
    ]);
    expect(toggled).toEqual([]);
  });

  it('picks a node with a plain click and a section with Ctrl + click', () => {
    open();
    const toggled: string[] = [];
    fixture!.componentInstance.toggled.subscribe(id => toggled.push(id));

    pointerClick(rowOf('Nodo B'));
    pointerClick(rowOf('Zona 1'), { ctrlKey: true });

    expect(toggled).toEqual(['b', 'z1']);
  });

  it('picks a section when it is activated with the keyboard, since it cannot send a modifier', () => {
    open();
    const toggled: string[] = [];
    fixture!.componentInstance.toggled.subscribe(id => toggled.push(id));

    // A button activated with Enter or Space sends a click with `detail` 0.
    rowOf('Unidad 2').click();

    expect(toggled).toEqual(['u2']);
  });

  it('folds a section with Left and unfolds it with Right', () => {
    open();
    const unit = rowOf('Unidad 1');
    unit.focus();

    unit.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture!.detectChanges();
    expect(rowOf('Unidad 1').getAttribute('aria-expanded')).toBe('false');

    rowOf('Unidad 1').focus();
    rowOf('Unidad 1').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    fixture!.detectChanges();
    expect(rowOf('Unidad 1').getAttribute('aria-expanded')).toBe('true');
  });

  it('shows the place in the rule, the tick and how much of a section is picked', () => {
    open(['b', 'a', 'c']);

    const second = rowOf('Nodo A');
    expect(second.getAttribute('aria-pressed')).toBe('true');
    expect(second.classList.contains('picked')).toBe(true);
    expect(second.textContent).toContain('2');
    expect(second.getAttribute('aria-label')).toContain('prerrequisito 2');

    expect(rowOf('Unidad 1').textContent).toContain('3 en la regla');
    expect(rowOf('Unidad 2').getAttribute('aria-pressed')).toBe('false');
  });

  it('drops the pick on Esc', () => {
    open(['a']);
    let cleared = 0;
    fixture!.componentInstance.cleared.subscribe(() => (cleared += 1));

    host()
      .querySelector('.tree')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(cleared).toBe(1);
  });

  it('walks the rows with the arrow keys', () => {
    open(['a']);

    const enabled = Array.from(
      host().querySelectorAll<HTMLElement>('[data-prerequisite-row]:not([disabled])'),
    );
    expect(enabled.length).toBeGreaterThan(1);
    enabled[0].focus();

    enabled[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(enabled[1]);

    enabled[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).toBe(enabled[enabled.length - 1]);
  });

  it('shows a blocked element with the reason and never picks it', () => {
    create([
      {
        element: { id: 'u1', kind: 'section', name: 'Unidad 1', path: '', blocked: false },
        nodes: [{ id: 'x', kind: 'node', name: 'Nodo X', path: '', blocked: true }],
        sections: [],
      },
    ]);
    const toggled: string[] = [];
    fixture!.componentInstance.toggled.subscribe(id => toggled.push(id));

    const blocked = rowOf('Nodo X');
    expect((blocked as HTMLButtonElement).disabled).toBe(true);
    expect(blocked.textContent).toContain('cerraría un ciclo');

    blocked.click();

    expect(toggled).toEqual([]);
  });
});
