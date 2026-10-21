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

  it('shows the range in date fields, each one saying it is in UTC', () => {
    const dates = host().querySelectorAll<HTMLInputElement>('input[type="date"]');
    expect(Array.from(dates).map(input => input.value)).toEqual(['2026-08-01', '2026-10-12']);
    const hints = Array.from(host().querySelectorAll('generic-input.date')).map(field =>
      field.querySelector('.tpi-hint')?.textContent?.trim(),
    );
    expect(hints).toEqual(['Fecha en UTC.', 'Fecha en UTC. Rango de hasta 12 meses.']);
  });

  it('bounds each date by the other, so the picker offers no reversed range', () => {
    const [from, to] = Array.from(host().querySelectorAll<HTMLInputElement>('input[type="date"]'));
    expect(from.max).toBe('2026-10-12');
    expect(to.min).toBe('2026-08-01');
  });

  it('leaves a date unbounded while the other one is empty', () => {
    fixture.componentRef.setInput('to', '');
    fixture.detectChanges();

    const from = host().querySelector<HTMLInputElement>('input[type="date"]')!;
    expect(from.hasAttribute('max')).toBe(false);
  });

  it('reports the granularity the admin picks', () => {
    const picked: string[] = [];
    fixture.componentInstance.granularityChange.subscribe(value => picked.push(value));

    const select = host().querySelector<HTMLSelectElement>('generic-select.granularity select')!;
    select.value = 'day';
    select.dispatchEvent(new Event('change'));

    expect(picked).toEqual(['day']);
  });

  it('reports the domain the admin picks', () => {
    const picked: string[] = [];
    fixture.componentInstance.domainChange.subscribe(value => picked.push(value));

    const select = host().querySelector<HTMLSelectElement>('generic-select.domain select');
    select!.value = 'tutor';
    select!.dispatchEvent(new Event('change'));

    expect(picked).toEqual(['tutor']);
  });

  it('reports each date on its own output, not crossed', () => {
    const from: string[] = [];
    const to: string[] = [];
    fixture.componentInstance.fromChange.subscribe(value => from.push(value));
    fixture.componentInstance.toChange.subscribe(value => to.push(value));

    const [fromInput, toInput] = Array.from(
      host().querySelectorAll<HTMLInputElement>('input[type="date"]'),
    );
    fromInput.value = '2026-01-01';
    fromInput.dispatchEvent(new Event('input'));
    toInput.value = '2026-03-31';
    toInput.dispatchEvent(new Event('input'));

    expect(from).toEqual(['2026-01-01']);
    expect(to).toEqual(['2026-03-31']);
  });

  it('reports when the admin checks "Incluir cursos sin IA"', () => {
    const checked: boolean[] = [];
    fixture.componentInstance.includeNonAiChange.subscribe(value => checked.push(value));

    host().querySelector<HTMLInputElement>('generic-checkbox input[type="checkbox"]')!.click();

    expect(checked).toEqual([true]);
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
