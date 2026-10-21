import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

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

    it('gives each detail a unique id, ready for the aria-controls of its button', () => {
      toggles()[0].click();
      toggles()[1].click();
      fixture.detectChanges();

      const ids = Array.from(host().querySelectorAll('.bar-detail')).map(detail => detail.id);
      expect(ids).toHaveLength(2);
      expect(ids[0]).toMatch(/^timeseries-detail-\d+-2026-09-28$/);
      expect(new Set(ids).size).toBe(2);
    });

    it('tells whether a detail is open, and points the button at it while it is', () => {
      expect(toggles()[0].getAttribute('aria-expanded')).toBe('false');
      expect(toggles()[0].hasAttribute('aria-controls')).toBe(false);

      toggles()[0].click();
      fixture.detectChanges();

      const detail = host().querySelector('.bar-detail')!;
      expect(toggles()[0].getAttribute('aria-expanded')).toBe('true');
      expect(toggles()[0].getAttribute('aria-controls')).toBe(detail.id);
      expect(toggles()[1].getAttribute('aria-expanded')).toBe('false');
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
  describe('legend', () => {
    const items = (): HTMLElement[] =>
      Array.from(host().querySelectorAll<HTMLElement>('.legend .legend-item'));

    it('draws no legend when it is given no states', () => {
      fixture.componentRef.setInput('bars', [bar()]);
      fixture.detectChanges();

      expect(host().querySelector('.legend')).toBeNull();
    });

    it('names each state with its meaning, as a labelled list', () => {
      fixture.componentRef.setInput('bars', [bar()]);
      fixture.componentRef.setInput('legendLabel', 'Referencias del gráfico');
      fixture.componentRef.setInput('legend', [
        {
          key: 'closed',
          label: 'Cerrado',
          description: 'suma todos sus días.',
          isIncomplete: false,
        },
        { key: 'partial', label: 'Parcial', description: 'sigue en curso.', isIncomplete: true },
      ]);
      fixture.detectChanges();

      const legend = host().querySelector('ul.legend')!;
      expect(legend.getAttribute('aria-label')).toBe('Referencias del gráfico');
      expect(items().map(item => item.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
        'Cerrado suma todos sus días.',
        'Parcial sigue en curso.',
      ]);
    });

    it('paints the swatch with the tone of its bars and hides it from screen readers', () => {
      fixture.componentRef.setInput('bars', [bar()]);
      fixture.componentRef.setInput('legend', [
        { key: 'closed', label: 'Cerrado', description: '', isIncomplete: false },
        { key: 'clipped', label: 'Recortado', description: '', isIncomplete: true },
      ]);
      fixture.detectChanges();

      const swatches = items().map(item => item.querySelector('.legend-swatch')!);
      expect(swatches.map(swatch => swatch.classList.contains('is-incomplete'))).toEqual([
        false,
        true,
      ]);
      expect(swatches.every(swatch => swatch.getAttribute('aria-hidden') === 'true')).toBe(true);
    });
  });

  it('hides the bars from screen readers, since each row already reads its amount', () => {
    fixture.componentRef.setInput('bars', [bar()]);
    fixture.detectChanges();

    expect(host().querySelector('generic-progress')?.getAttribute('aria-hidden')).toBe('true');
  });

  /** Scale and drawn length (percent of the track) of every bar, as rendered. */
  const drawnBars = (): { max: string | null; width: number }[] =>
    Array.from(host().querySelectorAll<HTMLElement>('[role="progressbar"]')).map(progress => ({
      max: progress.getAttribute('aria-valuemax'),
      width: parseFloat(progress.querySelector<HTMLElement>('span')?.style.width ?? ''),
    }));

  it('measures the bars against the scale it is given, so a page keeps the whole-range scale', () => {
    fixture.componentRef.setInput('bars', [bar({ value: 3 })]);
    fixture.componentRef.setInput('scale', 12);
    fixture.detectChanges();

    expect(drawnBars()).toEqual([{ max: '12', width: 25 }]);
  });

  it('scales every bar against the most expensive period when no scale is given', () => {
    fixture.componentRef.setInput('bars', [
      bar({ value: 1 }),
      bar({ key: '2026-10-05', label: '05/10', value: 4 }),
    ]);
    fixture.detectChanges();

    expect(drawnBars()).toEqual([
      { max: '4', width: 25 },
      { max: '4', width: 100 },
    ]);
  });

  it('draws empty bars against a scale of one when every period is zero', () => {
    fixture.componentRef.setInput('bars', [
      bar({ value: 0 }),
      bar({ key: '2026-10-05', label: '05/10', value: 0 }),
    ]);
    fixture.detectChanges();

    expect(drawnBars()).toEqual([
      { max: '1', width: 0 },
      { max: '1', width: 0 },
    ]);
  });
});
