import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GenericTable } from '@2026-p4-fe/ui';

import { provideSwitchableI18n } from '../../../../core/i18n/i18n-testing';
import { I18nPort } from '../../../../core/i18n/i18n.port';
import { DashboardAccessibleChartComponent } from './dashboard-accessible-chart.component';

describe('DashboardAccessibleChartComponent', () => {
  let fixture: ComponentFixture<DashboardAccessibleChartComponent>;
  let i18n: I18nPort;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  function setInputs(rows = 2): void {
    fixture.componentRef.setInput('chartType', 'line');
    fixture.componentRef.setInput('caption', 'XP earned by week');
    fixture.componentRef.setInput(
      'chartData',
      Array.from({ length: rows }, (_, index) => ({
        label: `Week ${index + 1}`,
        value: index + 1,
      })),
    );
    fixture.componentRef.setInput('tableColumns', [
      { key: 'week', header: 'Week' },
      { key: 'xp', header: 'XP' },
    ]);
    fixture.componentRef.setInput(
      'tableRows',
      Array.from({ length: rows }, (_, index) => ({
        week: `Week ${index + 1}`,
        xp: index + 1,
      })),
    );
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardAccessibleChartComponent],
      providers: [provideSwitchableI18n()],
    });
    fixture = TestBed.createComponent(DashboardAccessibleChartComponent);
    i18n = TestBed.inject(I18nPort);
  });

  afterEach(() => {
    fixture.destroy();
    TestBed.resetTestingModule();
  });

  it('renders an empty state instead of a chart or table when there is no data', () => {
    setInputs(0);

    expect(root().querySelector('generic-empty-state')).not.toBeNull();
    expect(root().querySelector('generic-chart')).toBeNull();
    expect(root().querySelector('generic-table')).toBeNull();
    expect(root().textContent).toContain(i18n.t('dashboards.common.empty'));
  });

  it('updates the empty-state title when the selected language changes', async () => {
    setInputs(0);
    expect(root().textContent).toContain(i18n.t('dashboards.common.empty'));

    await i18n.setLang('en');
    fixture.detectChanges();

    expect(root().textContent).toContain(i18n.t('dashboards.common.empty'));
  });

  it('switches from the chart to its accessible table when the view toggle changes mode', () => {
    setInputs();

    expect(root().querySelector('generic-chart')).not.toBeNull();
    expect(root().querySelector('generic-table')).toBeNull();

    fixture.debugElement
      .query(By.css('generic-view-toggle'))
      .triggerEventHandler('modeChange', 'list');
    fixture.detectChanges();

    expect(root().querySelector('generic-chart')).toBeNull();
    expect(root().querySelector('generic-table')).not.toBeNull();
  });

  it('updates the toggle accessible labels when the selected language changes', async () => {
    setInputs();

    const toggleLabels = (): string => {
      const toggle = root().querySelector('generic-view-toggle');
      const labelledElements = Array.from(toggle?.querySelectorAll('[aria-label]') ?? []);
      const ariaLabels = labelledElements.map(element => element.getAttribute('aria-label') ?? '');
      return `${toggle?.textContent ?? ''} ${ariaLabels.join(' ')}`;
    };

    const spanishChartLabel = i18n.t('dashboards.common.chartView');
    const spanishTableLabel = i18n.t('dashboards.common.tableView');
    expect(toggleLabels()).toContain(spanishChartLabel);
    expect(toggleLabels()).toContain(spanishTableLabel);

    await i18n.setLang('en');
    fixture.detectChanges();

    const englishChartLabel = i18n.t('dashboards.common.chartView');
    const englishTableLabel = i18n.t('dashboards.common.tableView');
    expect(englishChartLabel).not.toBe(spanishChartLabel);
    expect(englishTableLabel).not.toBe(spanishTableLabel);
    expect(toggleLabels()).toContain(englishChartLabel);
    expect(toggleLabels()).toContain(englishTableLabel);
  });

  it('caps the default accessible table page size at 10 rows', () => {
    setInputs(12);
    fixture.debugElement
      .query(By.css('generic-view-toggle'))
      .triggerEventHandler('modeChange', 'list');
    fixture.detectChanges();

    const table = fixture.debugElement.query(By.directive(GenericTable))
      .componentInstance as GenericTable;
    expect(table.pageSize()).toBe(10);
    expect(table.pageCount()).toBe(2);
  });

  it('honors a positive custom page size for the accessible table', () => {
    setInputs(12);
    fixture.componentRef.setInput('pageSize', 4);
    fixture.debugElement
      .query(By.css('generic-view-toggle'))
      .triggerEventHandler('modeChange', 'list');
    fixture.detectChanges();

    const table = fixture.debugElement.query(By.directive(GenericTable))
      .componentInstance as GenericTable;
    expect(table.pageSize()).toBe(4);
    expect(table.pageCount()).toBe(3);
  });
});
