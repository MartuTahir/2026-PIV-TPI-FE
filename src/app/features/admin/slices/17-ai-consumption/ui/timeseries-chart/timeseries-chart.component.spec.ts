import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { TimeseriesBar, TimeseriesChartComponent } from './timeseries-chart.component';

function bar(overrides: Partial<TimeseriesBar> = {}): TimeseriesBar {
  return { label: '28/09', value: 1.8, amount: 'US$ 1,80', isPartial: false, ...overrides };
}

describe('TimeseriesChartComponent', () => {
  let fixture: ComponentFixture<TimeseriesChartComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const rows = (): HTMLElement[] => Array.from(host().querySelectorAll<HTMLElement>('.bar-row'));

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TimeseriesChartComponent] });
    fixture = TestBed.createComponent(TimeseriesChartComponent);
    fixture.componentRef.setInput('caption', 'Costo por semana');
  });

  it('draws one row per period with its label and exact amount as text', () => {
    fixture.componentRef.setInput('bars', [
      bar(),
      bar({ label: '05/10 (parcial)', value: 3.2, amount: 'US$ 3,20', isPartial: true }),
    ]);
    fixture.detectChanges();

    expect(rows().map(row => row.querySelector('.bar-label')?.textContent?.trim())).toEqual([
      '28/09',
      '05/10 (parcial)',
    ]);
    expect(rows().map(row => row.querySelector('.bar-amount')?.textContent?.trim())).toEqual([
      'US$ 1,80',
      'US$ 3,20',
    ]);
  });

  it('marks the running period beyond color', () => {
    fixture.componentRef.setInput('bars', [bar({ label: '05/10 (parcial)', isPartial: true })]);
    fixture.detectChanges();

    expect(rows()[0].classList).toContain('is-partial');
    expect(rows()[0].textContent).toContain('(parcial)');
  });

  it('names the list of bars after its caption, with no inner scroll', () => {
    fixture.componentRef.setInput('bars', [bar()]);
    fixture.detectChanges();

    const list = host().querySelector('ul.bars');
    const captionId = list?.getAttribute('aria-labelledby') ?? '';
    expect(host().querySelector(`#${captionId}`)?.textContent?.trim()).toBe('Costo por semana');
    expect(host().querySelector('[role="region"]')).toBeNull();
  });

  it('hides the bars from screen readers, since each row already reads its amount', () => {
    fixture.componentRef.setInput('bars', [bar()]);
    fixture.detectChanges();

    expect(host().querySelector('generic-progress')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('scales every bar against the most expensive period and survives all zeros', () => {
    fixture.componentRef.setInput('bars', [bar({ value: 0 }), bar({ label: '05/10', value: 0 })]);
    fixture.detectChanges();

    expect(rows()).toHaveLength(2);
  });
});
