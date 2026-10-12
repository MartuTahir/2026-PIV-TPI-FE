import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericStat } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { MonthConsumption } from '../../data-access/ai-consumption.models';
import { MonthMetricsComponent } from './month-metrics.component';

const MONTH: MonthConsumption = {
  month: '2026-10',
  costUsd: '16.7500',
  calls: 12345,
  tokensIn: 1234567,
  tokensOut: 89012,
  ceilingUsd: '50.0000',
  ceilingUsedPct: '33.50',
  projectedCloseUsd: '33.1000',
  isPartial: true,
};

describe('MonthMetricsComponent', () => {
  let fixture: ComponentFixture<MonthMetricsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MonthMetricsComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(MonthMetricsComponent);
  });

  function render(month: MonthConsumption = MONTH): void {
    fixture.componentRef.setInput('month', month);
    fixture.detectChanges();
  }

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const stats = (): GenericStat[] =>
    fixture.debugElement
      .queryAll(By.directive(GenericStat))
      .map(node => node.componentInstance as GenericStat);
  const statNamed = (label: string): GenericStat | undefined =>
    stats().find(stat => stat.label() === label);

  it('says which month the data belongs to', () => {
    // GIVEN the month the service measured
    // WHEN
    render();

    // THEN
    expect(element().textContent).toContain('Datos de Octubre de 2026');
  });

  it('titles the block with a second-level heading and keeps the stats a list', () => {
    // GIVEN the month the service measured
    // WHEN the block renders
    render();

    // THEN the heading keeps the order of the page, and the list keeps its role without bullets
    const heading = element().querySelector('[role="heading"]');
    expect(heading?.textContent).toContain('Datos de Octubre de 2026');
    expect(heading?.getAttribute('aria-level')).toBe('2');
    expect(element().querySelector('ul.stats')?.getAttribute('role')).toBe('list');
  });

  it('writes the cost and the ceiling exactly, in US dollars', () => {
    // GIVEN
    // WHEN
    render();

    // THEN
    expect(statNamed('Costo del mes')?.value()).toBe('US$ 16,75');
    expect(statNamed('Techo mensual')?.value()).toBe('US$ 50,00');
  });

  it('keeps every decimal the service sends, up to four, and groups the thousands', () => {
    // GIVEN a tiny cost and a big one
    // WHEN
    render({ ...MONTH, costUsd: '0.0001' });
    const tiny = statNamed('Costo del mes')?.value();
    fixture.componentRef.setInput('month', { ...MONTH, costUsd: '1234567.8900' });
    fixture.detectChanges();
    const big = statNamed('Costo del mes')?.value();

    // THEN
    expect(tiny).toBe('US$ 0,0001');
    expect(big).toBe('US$ 1.234.567,89');
  });

  it('shows the calls and the tokens grouped by the language of the user', () => {
    // GIVEN
    // WHEN
    render();

    // THEN
    expect(statNamed('Llamadas')?.value()).toBe('12.345');
    expect(statNamed('Tokens de entrada')?.value()).toBe('1.234.567');
    expect(statNamed('Tokens de salida')?.value()).toBe('89.012');
  });

  it('marks the current month as partial and shows its linear projection', () => {
    // GIVEN a month that has not ended
    // WHEN
    render();

    // THEN
    expect(element().textContent).toContain('Mes en curso (parcial)');
    expect(statNamed('Proyección de cierre')?.value()).toBe('US$ 33,10');
    expect(statNamed('Proyección de cierre')?.hint()).toBe(
      'Estimación lineal hasta el fin de mes.',
    );
    expect(stats().length).toBe(6);
  });

  it('marks a past month as closed and leaves its projection out, since it is the cost itself', () => {
    // GIVEN a month that already ended
    // WHEN
    render({ ...MONTH, isPartial: false, projectedCloseUsd: MONTH.costUsd });

    // THEN
    expect(element().textContent).toContain('Mes cerrado');
    expect(element().textContent).not.toContain('Mes en curso');
    expect(statNamed('Proyección de cierre')).toBeUndefined();
    expect(stats().length).toBe(5);
  });
});
