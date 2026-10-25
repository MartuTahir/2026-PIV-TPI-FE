import { ComponentFixture, TestBed } from '@angular/core/testing';
import { outputToObservable } from '@angular/core/rxjs-interop';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { MultiSelectDropdownComponent } from './multi-select-dropdown.component';

describe('MultiSelectDropdownComponent', () => {
  let fixture: ComponentFixture<MultiSelectDropdownComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MultiSelectDropdownComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(MultiSelectDropdownComponent);
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  function setInputs(values: {
    label?: string;
    options?: { value: string; label: string }[];
    groups?: { name: string; options: { value: string; label: string }[] }[];
    selected?: string[];
    emptyLabel?: string;
  }): void {
    if (values.label !== undefined) fixture.componentRef.setInput('label', values.label);
    if (values.options !== undefined) fixture.componentRef.setInput('options', values.options);
    if (values.groups !== undefined) fixture.componentRef.setInput('groups', values.groups);
    if (values.selected !== undefined) fixture.componentRef.setInput('selected', values.selected);
    if (values.emptyLabel !== undefined)
      fixture.componentRef.setInput('emptyLabel', values.emptyLabel);
    fixture.detectChanges();
  }

  /** Opens the popover, so the checkbox markup the tests interact with is rendered. */
  function open(): void {
    host().querySelector<HTMLButtonElement>('.dropdown-trigger')?.click();
    fixture.detectChanges();
  }

  it('init_noSelection_rendersLabelAndEmptyTrigger', () => {
    setInputs({ label: 'Rol', options: [{ value: 'ADMIN', label: 'Administrador' }] });

    const text = host().textContent ?? '';
    expect(text).toContain('Rol');
    expect(text).toContain('Todos');
  });

  it('layout_usesTheKitFieldAndControlClasses', () => {
    setInputs({ label: 'Rol', options: [{ value: 'ADMIN', label: 'Administrador' }] });

    expect(host().querySelector('.field-container')?.classList.contains('tpi-field')).toBe(true);
    expect(host().querySelector('.dropdown-trigger')?.classList.contains('tpi-control')).toBe(true);
  });

  it('triggerLabel_selectionReported_showsCount', () => {
    setInputs({
      label: 'Rol',
      options: [
        { value: 'ADMIN', label: 'Administrador' },
        { value: 'GESTOR', label: 'Gestor' },
      ],
      selected: ['ADMIN'],
    });

    expect(host().querySelector('.trigger-text')?.textContent?.trim()).toBe('1 seleccionado de 2');
  });

  it('toggle_allValuesEmitted_onCheckboxChange', () => {
    const emitted: string[][] = [];
    outputToObservable(fixture.componentInstance.selectionChange).subscribe(values =>
      emitted.push(values),
    );
    setInputs({
      label: 'Estado',
      options: [{ value: 'ACTIVE', label: 'Activo' }],
      selected: [],
    });
    open();

    host().querySelector<HTMLInputElement>('.popover-body input[type="checkbox"]')?.click();
    expect(emitted).toEqual([['ACTIVE']]);
  });

  it('toggle_all_emitsAllValues', () => {
    const emitted: string[][] = [];
    outputToObservable(fixture.componentInstance.selectionChange).subscribe(values =>
      emitted.push(values),
    );
    setInputs({
      label: 'Eventos',
      options: [
        { value: 'A', label: 'Uno' },
        { value: 'B', label: 'Dos' },
      ],
      selected: [],
    });
    open();

    host().querySelector<HTMLInputElement>('.popover-header input[type="checkbox"]')?.click();
    expect(emitted).toEqual([['A', 'B']]);
  });

  it('clear_withSelection_emitsEmpty', () => {
    const emitted: string[][] = [];
    outputToObservable(fixture.componentInstance.selectionChange).subscribe(values =>
      emitted.push(values),
    );
    setInputs({
      label: 'Rol',
      options: [{ value: 'ADMIN', label: 'Administrador' }],
      selected: ['ADMIN'],
    });
    open();

    host().querySelector<HTMLButtonElement>('.clear-link-btn')?.click();
    expect(emitted).toEqual([[]]);
  });

  it('groups_withCategories_rendersCategoryHeaders', () => {
    setInputs({
      label: 'Eventos',
      groups: [{ name: 'Parámetros', options: [{ value: 'P', label: 'Cambio de parámetro' }] }],
    });
    open();

    const text = host().textContent ?? '';
    expect(text).toContain('Parámetros');
    expect(host().querySelector('.category-header')).not.toBeNull();
  });
});
