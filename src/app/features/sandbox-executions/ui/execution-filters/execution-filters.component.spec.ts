import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GenericInput, GenericSelect } from '@2026-p4-fe/ui';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SearchableSelectComponent } from '../../../../shared/ui/searchable-select/searchable-select.component';
import { ExecutionFiltersComponent } from './execution-filters.component';

const OPTIONS = [
  { value: 'c-1', label: 'Carrito de compras' },
  { value: 'c-2', label: 'Biblioteca' },
];

describe('ExecutionFiltersComponent', () => {
  let fixture: ComponentFixture<ExecutionFiltersComponent>;
  let element: HTMLElement;

  function render(inputs: Record<string, unknown> = {}): void {
    for (const [name, value] of Object.entries({ challengeOptions: OPTIONS, ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  function dateInputs(): GenericInput[] {
    return fixture.debugElement
      .queryAll(By.directive(GenericInput))
      .map(debug => debug.componentInstance as GenericInput);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(ExecutionFiltersComponent);
    element = fixture.nativeElement as HTMLElement;
  });

  it('is a search region named after the executions', () => {
    render();

    const region = element.querySelector('[role="search"]');
    expect(region?.getAttribute('aria-label')).toBe('Filtros de ejecuciones');
  });

  it('labels every filter with visible text', () => {
    render();

    const text = element.textContent ?? '';
    for (const label of ['Desafío', 'Estado', 'Desde', 'Hasta']) {
      expect(text).toContain(label);
    }
  });

  it('offers all the technical statuses, with «Todos» first', () => {
    render();

    const select = fixture.debugElement.query(By.directive(GenericSelect))
      .componentInstance as GenericSelect;
    const labels = select.options().map(option => option.label);
    expect(labels[0]).toBe('Todos');
    expect(labels.slice(1)).toEqual([
      'En cola',
      'Corriendo',
      'Corregida',
      'Tiempo agotado',
      'Memoria agotada',
      'Error del sistema',
    ]);
    expect(select.options()[0].value).toBe('');
  });

  it('reports the challenge, the status and the dates the user picks', () => {
    render();
    const reported: Record<string, string> = {};
    const component = fixture.componentInstance;
    component.challengeChange.subscribe(value => (reported['challenge'] = value));
    component.statusChange.subscribe(value => (reported['status'] = value));
    component.fromChange.subscribe(value => (reported['from'] = value));
    component.toChange.subscribe(value => (reported['to'] = value));

    (
      fixture.debugElement.query(By.directive(SearchableSelectComponent))
        .componentInstance as SearchableSelectComponent
    ).valueChange.emit('c-2');
    (
      fixture.debugElement.query(By.directive(GenericSelect)).componentInstance as GenericSelect
    ).value.set('TIMEOUT');
    const [from, to] = dateInputs();
    from.value.set('2026-10-01');
    to.value.set('2026-10-20');

    expect(reported).toEqual({
      challenge: 'c-2',
      status: 'TIMEOUT',
      from: '2026-10-01',
      to: '2026-10-20',
    });
  });

  it('uses date fields for the range', () => {
    render();

    const [from, to] = dateInputs();
    expect(from.type()).toBe('date');
    expect(to.type()).toBe('date');
  });

  it('does not offer to clear anything while no filter is active', () => {
    render();

    expect(element.textContent).not.toContain('Limpiar filtros');
  });

  it('counts the active filters and clears them from the bar', () => {
    render({ status: 'TIMEOUT', from: '2026-10-01' });
    let cleared = 0;
    fixture.componentInstance.cleared.subscribe(() => cleared++);

    const button = Array.from(element.querySelectorAll('button')).find(candidate =>
      candidate.textContent?.includes('Limpiar filtros (2)'),
    );
    button?.click();

    expect(button).toBeDefined();
    expect(cleared).toBe(1);
  });

  it('explains a range that ends before it starts', () => {
    render({ from: '2026-10-20', to: '2026-10-01' });

    expect(element.textContent).toContain('La fecha «Desde» no puede ser posterior a «Hasta».');
  });

  it('says how many results the server found', () => {
    render({ total: 27 });

    expect(element.querySelector('[role="status"]')?.textContent).toContain('27 resultados');
  });

  it('keeps the challenge picker disabled while the challenges load', () => {
    render({ challengesLoading: true });

    const picker = fixture.debugElement.query(By.directive(SearchableSelectComponent))
      .componentInstance as SearchableSelectComponent;
    expect(picker.disabled()).toBe(true);
  });
});
