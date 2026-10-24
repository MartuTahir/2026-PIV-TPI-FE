import { ComponentFixture, TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GenericChartPoint, GenericTableColumn, GenericTableRow } from '@2026-p4-fe/ui';

import { englishI18n, FakeI18nPort, spanishI18n } from '../../../../core/i18n/i18n-testing';
import { I18nParams, LangCode } from '../../../../core/i18n/i18n.models';
import { I18nPort } from '../../../../core/i18n/i18n.port';
import { DashboardAccessibleChartComponent } from './dashboard-accessible-chart.component';

/**
 * Port whose `t()` reads no signal, like the production adapter: a label built with `t()` alone
 * would not follow a language change here, so the specs below fail if the component stops using
 * the reactive `translate()`.
 */
class PlainFieldPort extends FakeI18nPort {
  private readonly dictionaries = { es: spanishI18n(), en: englishI18n() };
  private active: LangCode = 'es';

  override t(key: string, params?: I18nParams): string {
    return this.dictionaries[this.active].t(key, params);
  }

  override async setLang(lang: LangCode): Promise<void> {
    this.active = lang;
    await super.setLang(lang);
  }
}

const POINTS: GenericChartPoint[] = [
  { label: 'Week 1', value: 100 },
  { label: 'Week 2', value: 250 },
  { label: 'Week 3', value: 450 },
];

const pointsOf = (count: number): GenericChartPoint[] =>
  Array.from({ length: count }, (_, index) => ({ label: `Week ${index + 1}`, value: index + 1 }));

describe('DashboardAccessibleChartComponent', () => {
  let fixture: ComponentFixture<DashboardAccessibleChartComponent>;
  let i18n: I18nPort;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  function render(inputs: Record<string, unknown> = {}): void {
    fixture.componentRef.setInput('chartType', 'line');
    fixture.componentRef.setInput('caption', 'XP earned by week');
    fixture.componentRef.setInput('chartData', POINTS);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  const toggleButtons = (): HTMLButtonElement[] =>
    Array.from(root().querySelectorAll<HTMLButtonElement>('generic-view-toggle button'));

  function showTable(): void {
    toggleButtons()[1].click();
    fixture.detectChanges();
  }

  const cells = (selector: string): string[] =>
    Array.from(root().querySelectorAll(selector)).map(cell => cell.textContent?.trim() ?? '');

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardAccessibleChartComponent],
      providers: [{ provide: I18nPort, useValue: new PlainFieldPort() }],
    });
    fixture = TestBed.createComponent(DashboardAccessibleChartComponent);
    i18n = TestBed.inject(I18nPort);
  });

  afterEach(() => {
    fixture.destroy();
    TestBed.resetTestingModule();
  });

  describe('without data', () => {
    it('shows only the empty state, with no chart, table or view toggle', () => {
      render({ chartData: [] });

      expect(root().querySelector('generic-empty-state')).not.toBeNull();
      expect(root().textContent).toContain(i18n.t('dashboards.common.empty'));
      expect(root().querySelector('generic-chart')).toBeNull();
      expect(root().querySelector('generic-table')).toBeNull();
      expect(root().querySelector('generic-view-toggle')).toBeNull();
    });

    it('shows the empty state even when custom table rows are given', () => {
      render({ chartData: [], tableRows: [{ label: 'Week 1', value: 1 }] });

      expect(root().querySelector('generic-empty-state')).not.toBeNull();
      expect(root().querySelector('generic-table')).toBeNull();
    });
  });

  describe('chart view', () => {
    it('opens on the chart, named by the caption and describing every point', () => {
      render();

      expect(root().querySelector('generic-chart')).not.toBeNull();
      expect(root().querySelector('generic-table')).toBeNull();
      expect(root().querySelector('figcaption')?.textContent).toContain('XP earned by week');
      const name = root().querySelector('generic-chart svg')?.getAttribute('aria-label') ?? '';
      expect(name).toContain('Week 1');
      expect(name).toContain('450');
    });

    it('points a screen reader user to the table view', () => {
      render();

      expect(root().querySelector('.tpi-sr-only')?.textContent).toContain(
        i18n.t('dashboards.a11y.chartDescriptionNotice'),
      );
    });

    it('marks the chart button as the pressed one', () => {
      render();

      const [chartButton, tableButton] = toggleButtons();
      expect(chartButton.getAttribute('aria-pressed')).toBe('true');
      expect(tableButton.getAttribute('aria-pressed')).toBe('false');
    });
  });

  describe('accessible table view', () => {
    it('switches to the table with the real toggle button and back to the chart', () => {
      render();

      showTable();
      expect(root().querySelector('generic-chart')).toBeNull();
      expect(root().querySelector('generic-table')).not.toBeNull();
      expect(toggleButtons()[1].getAttribute('aria-pressed')).toBe('true');
      expect(toggleButtons()[0].getAttribute('aria-pressed')).toBe('false');

      toggleButtons()[0].click();
      fixture.detectChanges();
      expect(root().querySelector('generic-chart')).not.toBeNull();
      expect(root().querySelector('generic-table')).toBeNull();
    });

    it('names the table with the same caption as the chart', () => {
      render();

      showTable();

      expect(root().querySelector('caption')?.textContent?.trim()).toBe('XP earned by week');
    });

    it('lists the same labels and values as the chart, under translated headers', () => {
      render();

      showTable();

      expect(cells('th')).toEqual([
        i18n.t('dashboards.common.labelColumn'),
        i18n.t('dashboards.common.valueColumn'),
      ]);
      expect(cells('tbody td')).toEqual(['Week 1', '100', 'Week 2', '250', 'Week 3', '450']);
    });

    it('prints the formatted values in the table, as the chart does', () => {
      render({ valueFormat: (value: number) => `${value} XP` });

      showTable();

      expect(cells('tbody td')).toEqual([
        'Week 1',
        '100 XP',
        'Week 2',
        '250 XP',
        'Week 3',
        '450 XP',
      ]);
    });

    it('uses the columns and rows of the consumer when the table needs more than the chart', () => {
      const columns: GenericTableColumn[] = [
        { key: 'week', header: 'Week' },
        { key: 'xp', header: 'XP' },
        { key: 'streak', header: 'Streak' },
      ];
      const rows: GenericTableRow[] = [{ week: 'Week 1', xp: 100, streak: 3 }];
      render({ tableColumns: columns, tableRows: rows });

      showTable();

      expect(cells('th')).toEqual(['Week', 'XP', 'Streak']);
      expect(cells('tbody td')).toEqual(['Week 1', '100', '3']);
    });

    it('shows every row on one page by default, without the Spanish-only pagination', () => {
      render({ chartData: pointsOf(12) });

      showTable();

      expect(root().querySelectorAll('tbody tr').length).toBe(12);
      expect(root().querySelector('generic-pagination')).toBeNull();
    });

    it('paginates only when the consumer asks for a page size', () => {
      render({ chartData: pointsOf(12), pageSize: 4 });

      showTable();

      expect(root().querySelectorAll('tbody tr').length).toBe(4);
      expect(root().querySelector('generic-pagination')).not.toBeNull();
    });

    it('ignores a page size that is not positive', () => {
      render({ chartData: pointsOf(12), pageSize: 0 });

      showTable();

      expect(root().querySelectorAll('tbody tr').length).toBe(12);
    });
  });

  describe('heading', () => {
    it('renders the heading of the block at the requested level', () => {
      render({ heading: 'XP over time', headingLevel: 2 });

      const heading = root().querySelector('[role="heading"]');
      expect(heading?.textContent?.trim()).toBe('XP over time');
      expect(heading?.getAttribute('aria-level')).toBe('2');
    });

    it('renders no heading when the page already names the chart', () => {
      render();

      expect(root().querySelector('generic-title')).toBeNull();
    });
  });

  describe('language', () => {
    const toggleTooltips = (): string[] => toggleButtons().map(b => b.getAttribute('title') ?? '');
    const toggleTexts = (): string[] => toggleButtons().map(b => b.textContent?.trim() ?? '');

    it('translates the toggle labels and tooltips, and follows a language change', async () => {
      render();
      expect(toggleTexts()).toEqual([
        i18n.t('dashboards.common.chartView'),
        i18n.t('dashboards.common.tableView'),
      ]);
      expect(toggleTooltips()).toEqual(['Ver los datos como gráfico', expect.any(String)]);
      const spanishTexts = toggleTexts();

      await i18n.setLang('en');
      fixture.detectChanges();

      expect(toggleTexts()).not.toEqual(spanishTexts);
      expect(toggleTexts()).toEqual(['Chart', 'Accessible table']);
      expect(toggleTooltips()).toEqual([
        'View the data as a chart',
        'View the same data as an accessible table',
      ]);
    });

    it('follows a language change in the empty state', async () => {
      render({ chartData: [] });
      expect(root().textContent).toContain('Sin datos registrados para este período.');

      await i18n.setLang('en');
      fixture.detectChanges();

      expect(root().textContent).toContain('No data recorded for this period.');
      expect(root().textContent).not.toContain('Sin datos registrados');
    });

    it('follows a language change in the table headers', async () => {
      render();
      showTable();
      expect(cells('th')).toEqual(['Categoría', 'Valor']);

      await i18n.setLang('en');
      fixture.detectChanges();

      expect(cells('th')).toEqual(['Category', 'Value']);
    });

    it('announces a chart with many points in the active language', async () => {
      render({ chartData: pointsOf(30) });
      const name = (): string =>
        root().querySelector('generic-chart svg')?.getAttribute('aria-label') ?? '';
      expect(name()).toContain('valores, máximo');

      await i18n.setLang('en');
      fixture.detectChanges();

      expect(name()).toContain('values, maximum');
      expect(name()).not.toContain('valores');
    });
  });
});
