import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  GenericChart,
  GenericChartPoint,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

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
      // GIVEN an empty chart dataset
      // WHEN the component is rendered
      render({ chartData: [] });

      // THEN only the empty state is displayed and visualization elements are absent
      expect(root().querySelector('generic-empty-state')).not.toBeNull();
      expect(root().textContent).toContain(i18n.t('dashboards.common.empty'));
      expect(root().querySelector('generic-chart')).toBeNull();
      expect(root().querySelector('generic-table')).toBeNull();
      expect(root().querySelector('generic-view-toggle')).toBeNull();
    });

    it('shows the empty state even when custom table rows are given', () => {
      // GIVEN empty chart points but custom table rows
      // WHEN the component is rendered
      render({ chartData: [], tableRows: [{ label: 'Week 1', value: 1 }] });

      // THEN empty state remains active because chartData has no elements
      expect(root().querySelector('generic-empty-state')).not.toBeNull();
      expect(root().querySelector('generic-table')).toBeNull();
    });

    it('handles a null chartData defensively without throwing runtime error', () => {
      // GIVEN a null chartData (the type forbids it, so it comes from a cast)
      // WHEN the component is rendered
      render({ chartData: null as unknown as GenericChartPoint[] });

      // THEN empty state is displayed without crashing
      expect(root().querySelector('generic-empty-state')).not.toBeNull();
      expect(root().querySelector('generic-chart')).toBeNull();
      expect(root().querySelector('generic-table')).toBeNull();
    });
  });

  describe('chart view', () => {
    it('opens on the chart, with the caption in its figure and every point in its name', () => {
      // GIVEN standard chart points
      // WHEN the component is rendered in its default view
      render();

      // THEN chart view is displayed with the caption as figcaption and the points as aria-label
      expect(root().querySelector('generic-chart')).not.toBeNull();
      expect(root().querySelector('generic-table')).toBeNull();
      expect(root().querySelector('figcaption')?.textContent).toContain('XP earned by week');
      const name = root().querySelector('generic-chart svg')?.getAttribute('aria-label') ?? '';
      expect(name).toContain('Week 1');
      expect(name).toContain('450');
    });

    it('points a screen reader user to the table view', () => {
      // GIVEN standard chart points
      // WHEN the component is rendered
      render();

      // THEN an accessibility helper notice for screen readers is rendered
      expect(root().querySelector('p.tpi-sr-only')?.textContent).toContain(
        i18n.t('dashboards.a11y.chartDescriptionNotice'),
      );
    });

    it('passes the chart type and the height to the kit chart', () => {
      // GIVEN a bar chart with a fixed height
      // WHEN the component is rendered
      render({ chartType: 'bar', height: 300 });

      // THEN the kit chart receives both inputs
      const chart = fixture.debugElement.query(By.directive(GenericChart))
        .componentInstance as GenericChart;
      expect(chart.type()).toBe('bar');
      expect(chart.height()).toBe(300);
    });

    it('lets the kit keep its aspect ratio when no height is given', () => {
      // GIVEN no height input
      // WHEN the component is rendered
      render();

      // THEN the kit chart gets no fixed height
      const chart = fixture.debugElement.query(By.directive(GenericChart))
        .componentInstance as GenericChart;
      expect(chart.height()).toBeUndefined();
    });

    it('formats the values in the name of the chart, as it does in the table', () => {
      // GIVEN a value format
      // WHEN the component is rendered in chart view
      render({ valueFormat: (value: number) => `${value} XP` });

      // THEN the accessible name of the kit chart carries the formatted values
      const name = root().querySelector('generic-chart svg')?.getAttribute('aria-label') ?? '';
      expect(name).toContain('100 XP');
      expect(name).toContain('450 XP');
    });

    it('marks the chart button as the pressed one', () => {
      // GIVEN standard chart points
      // WHEN the component is rendered in its default view
      render();

      // THEN toggle buttons reflect chart view active state
      const [chartButton, tableButton] = toggleButtons();
      expect(chartButton.getAttribute('aria-pressed')).toBe('true');
      expect(tableButton.getAttribute('aria-pressed')).toBe('false');
    });
  });

  describe('accessible table view', () => {
    it('switches to the table with the real toggle button and back to the chart', () => {
      // GIVEN a rendered component in chart view
      render();

      // WHEN switching to table view and back
      showTable();

      // THEN table is visible and toggle states update
      expect(root().querySelector('generic-chart')).toBeNull();
      expect(root().querySelector('generic-table')).not.toBeNull();
      expect(toggleButtons()[1].getAttribute('aria-pressed')).toBe('true');
      expect(toggleButtons()[0].getAttribute('aria-pressed')).toBe('false');

      // WHEN switching back to chart view
      toggleButtons()[0].click();
      fixture.detectChanges();

      // THEN chart is visible again
      expect(root().querySelector('generic-chart')).not.toBeNull();
      expect(root().querySelector('generic-table')).toBeNull();
    });

    it('names the table with the same caption as the chart', () => {
      // GIVEN a rendered component
      render();

      // WHEN navigating to table view
      showTable();

      // THEN table caption matches chart caption
      expect(root().querySelector('caption')?.textContent?.trim()).toBe('XP earned by week');
    });

    it('lists the same labels and values as the chart, under translated headers', () => {
      // GIVEN default chart points
      render();

      // WHEN switching to table view
      showTable();

      // THEN headers and cell values match expected translated columns and row points
      expect(cells('th')).toEqual([
        i18n.t('dashboards.common.labelColumn'),
        i18n.t('dashboards.common.valueColumn'),
      ]);
      expect(cells('tbody td')).toEqual(['Week 1', '100', 'Week 2', '250', 'Week 3', '450']);
    });

    it('prints the formatted values in the table, as the chart does', () => {
      // GIVEN a custom value formatting function
      // WHEN the component renders in table view
      render({ valueFormat: (value: number) => `${value} XP` });
      showTable();

      // THEN table cells display values formatted accordingly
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
      // GIVEN custom columns and rows
      const columns: GenericTableColumn[] = [
        { key: 'week', header: 'Week' },
        { key: 'xp', header: 'XP' },
        { key: 'streak', header: 'Streak' },
      ];
      const rows: GenericTableRow[] = [{ week: 'Week 1', xp: 100, streak: 3 }];

      // WHEN component renders with custom table definitions
      render({ tableColumns: columns, tableRows: rows });
      showTable();

      // THEN custom table columns and rows are rendered instead of defaults
      expect(cells('th')).toEqual(['Week', 'XP', 'Streak']);
      expect(cells('tbody td')).toEqual(['Week 1', '100', '3']);
    });

    it('shows every row on one page by default, without the Spanish-only pagination', () => {
      // GIVEN a dataset of 12 points
      // WHEN rendered without explicit pageSize
      render({ chartData: pointsOf(12) });
      showTable();

      // THEN all 12 rows are rendered and pagination component is absent
      expect(root().querySelectorAll('tbody tr').length).toBe(12);
      expect(root().querySelector('generic-pagination')).toBeNull();
    });

    it('paginates only when the consumer asks for a page size', () => {
      // GIVEN a dataset of 12 points and pageSize of 4
      // WHEN rendered in table view
      render({ chartData: pointsOf(12), pageSize: 4 });
      showTable();

      // THEN only 4 rows are displayed per page and pagination component is present
      expect(root().querySelectorAll('tbody tr').length).toBe(4);
      expect(root().querySelector('generic-pagination')).not.toBeNull();
    });

    it.each([0, -3])('ignores a page size that is not positive (%i)', pageSize => {
      // GIVEN a non-positive pageSize input
      // WHEN rendered in table view
      render({ chartData: pointsOf(12), pageSize });
      showTable();

      // THEN all rows are shown without pagination
      expect(root().querySelectorAll('tbody tr').length).toBe(12);
      expect(root().querySelector('generic-pagination')).toBeNull();
    });

    it('drops the screen reader notice about the table once the table is shown', () => {
      // GIVEN the chart view, which carries the notice
      render();
      expect(root().querySelector('p.tpi-sr-only')).not.toBeNull();

      // WHEN switching to the table
      showTable();

      // THEN the notice is gone, because the user is already in the table
      expect(root().querySelector('p.tpi-sr-only')).toBeNull();
    });

    it('translates the empty message of the table when the consumer gives no rows', async () => {
      // GIVEN points in the chart but an empty list of custom rows
      render({ tableRows: [] });

      // WHEN switching to the table
      showTable();

      // THEN the table says so with the dictionary text, not with the kit's Spanish default
      expect(root().textContent).toContain('Sin datos registrados para este período.');
      expect(root().textContent).not.toContain('Sin resultados');

      // AND it follows a language change
      await i18n.setLang('en');
      fixture.detectChanges();
      expect(root().textContent).toContain('No data recorded for this period.');
      expect(root().textContent).not.toContain('Sin datos registrados');
    });
  });

  describe('heading', () => {
    it('renders the heading of the block at the requested level', () => {
      // GIVEN heading and headingLevel inputs
      // WHEN component renders
      render({ heading: 'XP over time', headingLevel: 2 });

      // THEN title element is rendered with matching content and aria-level
      const heading = root().querySelector('[role="heading"]');
      expect(heading?.textContent?.trim()).toBe('XP over time');
      expect(heading?.getAttribute('aria-level')).toBe('2');
    });

    it('renders the heading at level 3 unless told otherwise', () => {
      // GIVEN a heading without a level
      // WHEN component renders
      render({ heading: 'XP over time' });

      // THEN the heading sits at the default level
      expect(root().querySelector('[role="heading"]')?.getAttribute('aria-level')).toBe('3');
    });

    it('renders no heading when the page already names the chart', () => {
      // GIVEN no heading input
      // WHEN component renders
      render();

      // THEN generic-title is omitted
      expect(root().querySelector('generic-title')).toBeNull();
    });
  });

  describe('language', () => {
    const toggleTooltips = (): string[] => toggleButtons().map(b => b.getAttribute('title') ?? '');
    const toggleTexts = (): string[] => toggleButtons().map(b => b.textContent?.trim() ?? '');

    it('translates the toggle labels and tooltips, and follows a language change', async () => {
      // GIVEN component rendered in Spanish
      render();
      expect(toggleTexts()).toEqual([
        i18n.t('dashboards.common.chartView'),
        i18n.t('dashboards.common.tableView'),
      ]);
      expect(toggleTooltips()).toEqual([
        'Ver los datos como gráfico',
        'Ver los mismos datos como tabla accesible',
      ]);
      const spanishTexts = toggleTexts();

      // WHEN language is changed to English
      await i18n.setLang('en');
      fixture.detectChanges();

      // THEN toggle labels and tooltips update to English
      expect(toggleTexts()).not.toEqual(spanishTexts);
      expect(toggleTexts()).toEqual(['Chart', 'Accessible table']);
      expect(toggleTooltips()).toEqual([
        'View the data as a chart',
        'View the same data as an accessible table',
      ]);
    });

    it('labels the toggle group and points to the table in the active language', async () => {
      // GIVEN component rendered in Spanish
      render();
      const groupLabel = (): string =>
        root().querySelector('generic-view-toggle [role="group"]')?.getAttribute('aria-label') ??
        '';
      const notice = (): string => root().querySelector('p.tpi-sr-only')?.textContent?.trim() ?? '';
      expect(groupLabel()).toBe('Seleccionar visualización de datos');
      expect(notice()).toBe(
        'Estos datos también están disponibles en una tabla accesible: usá el selector de vista.',
      );

      // WHEN switching language to English
      await i18n.setLang('en');
      fixture.detectChanges();

      // THEN the group name and the screen reader notice update to English
      expect(groupLabel()).toBe('Select data visualization');
      expect(notice()).toBe(
        'The same data is also available as an accessible table: use the view selector.',
      );
    });

    it('follows a language change in the empty state', async () => {
      // GIVEN component rendered with empty data in Spanish
      render({ chartData: [] });
      expect(root().textContent).toContain('Sin datos registrados para este período.');

      // WHEN switching language to English
      await i18n.setLang('en');
      fixture.detectChanges();

      // THEN empty state message updates to English
      expect(root().textContent).toContain('No data recorded for this period.');
      expect(root().textContent).not.toContain('Sin datos registrados');
    });

    it('follows a language change in the table headers', async () => {
      // GIVEN component rendered in Spanish table view
      render();
      showTable();
      expect(cells('th')).toEqual(['Categoría', 'Valor']);

      // WHEN switching language to English
      await i18n.setLang('en');
      fixture.detectChanges();

      // THEN table headers update to English
      expect(cells('th')).toEqual(['Category', 'Value']);
    });

    it('announces a chart with many points in the active language', async () => {
      // GIVEN component rendered with 30 points in Spanish
      render({ chartData: pointsOf(30) });
      const name = (): string =>
        root().querySelector('generic-chart svg')?.getAttribute('aria-label') ?? '';
      expect(name()).toContain('valores, máximo');

      // WHEN switching language to English
      await i18n.setLang('en');
      fixture.detectChanges();

      // THEN svg aria-label announcement updates to English
      expect(name()).toContain('values, maximum');
      expect(name()).not.toContain('valores');
    });
  });
});
