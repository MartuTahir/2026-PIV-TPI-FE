import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { TimeseriesFiltersComponent } from './timeseries-filters.component';

describe('TimeseriesFiltersComponent', () => {
  let fixture: ComponentFixture<TimeseriesFiltersComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TimeseriesFiltersComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(TimeseriesFiltersComponent);
    fixture.componentRef.setInput('granularityOptions', [
      { value: 'day', label: 'Día' },
      { value: 'week', label: 'Semana' },
    ]);
    fixture.componentRef.setInput('domainOptions', [
      { value: '', label: 'Todos los dominios' },
      { value: 'tutor', label: 'Tutor' },
    ]);
    fixture.componentRef.setInput('granularity', 'week');
    fixture.componentRef.setInput('domain', '');
    fixture.componentRef.setInput('from', '2026-08-01');
    fixture.componentRef.setInput('to', '2026-10-12');
    fixture.componentRef.setInput('includeNonAi', false);
    fixture.detectChanges();
  });

  it('groups the filters under a labelled group', () => {
    const group = host().querySelector('[role="group"]');
    expect(group?.getAttribute('aria-label')).toBe('Filtros de la evolución');
  });

  it('shows the range in date fields with their labels and the UTC hint', () => {
    const dates = host().querySelectorAll<HTMLInputElement>('input[type="date"]');
    expect(Array.from(dates).map(input => input.value)).toEqual(['2026-08-01', '2026-10-12']);
    expect(host().textContent).toContain('Fechas en UTC. Rango de hasta 12 meses.');
  });

  it('reports the domain the admin picks', () => {
    const picked: string[] = [];
    fixture.componentInstance.domainChange.subscribe(value => picked.push(value));

    const select = host().querySelector<HTMLSelectElement>('select');
    select!.value = 'tutor';
    select!.dispatchEvent(new Event('change'));

    expect(picked).toEqual(['tutor']);
  });

  it('shows a range problem on the date field it is about', () => {
    fixture.componentRef.setInput('toError', 'El rango no puede superar los 12 meses.');
    fixture.detectChanges();

    const [from, to] = Array.from(host().querySelectorAll('input[type="date"]'));
    expect(host().textContent).toContain('El rango no puede superar los 12 meses.');
    expect(to.getAttribute('aria-invalid')).toBe('true');
    expect(from.getAttribute('aria-invalid')).not.toBe('true');
  });
});
