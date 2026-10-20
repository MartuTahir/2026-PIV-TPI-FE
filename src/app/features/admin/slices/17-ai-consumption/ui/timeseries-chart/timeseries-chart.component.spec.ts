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

  it('render_periodsOfAPage_offersNoDetailPerRowSinceTheTableViewHasTheExactFigures', () => {
    // GIVEN
    fixture.componentRef.setInput('bars', [
      bar(),
      bar({ key: '2026-10-05', label: '05/10 (parcial)', isIncomplete: true }),
    ]);
    fixture.componentRef.setInput('note', 'Para ver las cifras exactas, elegí «Tabla».');

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(host().querySelector('button')).toBeNull();
    expect(host().textContent).not.toContain('Ver detalle');
    expect(host().querySelector('.note')?.textContent?.trim()).toBe(
      'Para ver las cifras exactas, elegí «Tabla».',
    );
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
