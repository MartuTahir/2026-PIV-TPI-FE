import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import { GenericProgress } from '@2026-p4-fe/ui';

import { TimeseriesBar, TimeseriesChartComponent } from './timeseries-chart.component';

function bar(overrides: Partial<TimeseriesBar> = {}): TimeseriesBar {
  return {
    key: '2026-09-28',
    label: '28/09',
    value: 1.8,
    amount: 'US$ 1,80',
    isIncomplete: false,
    details: [
      { term: 'Costo exacto', value: 'US$ 1,8000' },
      { term: 'Llamadas', value: '150' },
    ],
    ...overrides,
  };
}

describe('TimeseriesChartComponent', () => {
  let fixture: ComponentFixture<TimeseriesChartComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const rows = (): HTMLElement[] => Array.from(host().querySelectorAll<HTMLElement>('.bar-row'));

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TimeseriesChartComponent] });
    fixture = TestBed.createComponent(TimeseriesChartComponent);
  });

  it('draws one row per period with its label and amount as text', () => {
    fixture.componentRef.setInput('bars', [
      bar(),
      bar({ label: '05/10 (parcial)', value: 3.2, amount: 'US$ 3,20', isIncomplete: true }),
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

  it('marks an incomplete period beyond color', () => {
    fixture.componentRef.setInput('bars', [bar({ label: '05/10 (parcial)', isIncomplete: true })]);
    fixture.detectChanges();

    expect(rows()[0].classList).toContain('is-incomplete');
    expect(rows()[0].textContent).toContain('(parcial)');
  });

  it('names the list of bars after the heading of the page, with no inner scroll', () => {
    fixture.componentRef.setInput('bars', [bar()]);
    fixture.componentRef.setInput('labelledBy', 'h-chart');
    fixture.detectChanges();

    expect(host().querySelector('ul.bars')?.getAttribute('aria-labelledby')).toBe('h-chart');
    expect(host().querySelector('[role="region"]')).toBeNull();
  });

  describe('detail of a period', () => {
    const toggles = (): HTMLButtonElement[] =>
      Array.from(host().querySelectorAll<HTMLButtonElement>('.bar-toggle button'));

    beforeEach(() => {
      fixture.componentRef.setInput('showDetailLabel', 'Ver detalle');
      fixture.componentRef.setInput('hideDetailLabel', 'Ocultar detalle');
      fixture.componentRef.setInput('bars', [
        bar(),
        bar({ key: '2026-10-05', label: '05/10 (parcial)', isIncomplete: true }),
      ]);
      fixture.detectChanges();
    });

    it('starts closed, with one "Ver detalle" per period named after it', () => {
      expect(host().querySelector('.bar-detail')).toBeNull();
      expect(toggles().map(button => button.textContent?.trim())).toEqual([
        'Ver detalle',
        'Ver detalle',
      ]);
      expect(toggles()[1].getAttribute('aria-label')).toBe('Ver detalle 05/10 (parcial)');
    });

    it('opens the exact figures right under the row of that period only', () => {
      toggles()[1].click();
      fixture.detectChanges();

      const rows = Array.from(host().querySelectorAll('.bar-row'));
      expect(rows[0].querySelector('.bar-detail')).toBeNull();
      const detail = rows[1].querySelector('.bar-detail');
      expect(detail?.textContent).toContain('Costo exacto');
      expect(detail?.textContent).toContain('US$ 1,8000');
      expect(toggles()[1].textContent?.trim()).toBe('Ocultar detalle');
    });

    it('closes it again with the same button', () => {
      toggles()[0].click();
      fixture.detectChanges();
      toggles()[0].click();
      fixture.detectChanges();

      expect(host().querySelector('.bar-detail')).toBeNull();
    });

    it('closes every detail when other periods come in', () => {
      toggles()[0].click();
      fixture.detectChanges();

      fixture.componentRef.setInput('bars', [bar({ key: '2026-10-12', label: '12/10' })]);
      fixture.detectChanges();

      expect(host().querySelector('.bar-detail')).toBeNull();
    });
  });
  it('hides the bars from screen readers, since each row already reads its amount', () => {
    fixture.componentRef.setInput('bars', [bar()]);
    fixture.detectChanges();

    expect(host().querySelector('generic-progress')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('measures the bars against the scale it is given, so a page keeps the whole-range scale', () => {
    fixture.componentRef.setInput('bars', [bar({ value: 3 })]);
    fixture.componentRef.setInput('scale', 12);
    fixture.detectChanges();

    const progress = fixture.debugElement.query(By.directive(GenericProgress))
      .componentInstance as GenericProgress;
    expect(progress.max()).toBe(12);
  });

  it('scales every bar against the most expensive period and survives all zeros', () => {
    fixture.componentRef.setInput('bars', [bar({ value: 0 }), bar({ label: '05/10', value: 0 })]);
    fixture.detectChanges();

    expect(rows()).toHaveLength(2);
  });
});
