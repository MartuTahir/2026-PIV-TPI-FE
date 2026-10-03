import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ReportRunResponse } from '../../../../data-access/reports.models';
import { MISSING_VALUE, ReportResultsComponent } from './report-results.component';

const response = (overrides: Partial<ReportRunResponse> = {}): ReportRunResponse => ({
  metrics: ['APPROVAL_RATE', 'ACTIVE_STUDENTS'],
  groupBy: ['WEEK'],
  rows: [
    { dimensions: { WEEK: '2026-W36' }, values: { APPROVAL_RATE: 75.5, ACTIVE_STUDENTS: 12 } },
    { dimensions: { WEEK: '2026-W37' }, values: { APPROVAL_RATE: 80 } },
  ],
  unavailableMetrics: [],
  page: 0,
  size: 50,
  totalElements: 2,
  freshness: { asOf: '2026-10-01T12:00:00Z', stale: false, thresholdMinutes: 15, sources: [] },
  ...overrides,
});

describe('ReportResultsComponent', () => {
  let fixture: ComponentFixture<ReportResultsComponent>;
  let component: ReportResultsComponent;
  let requestedPages: number[];

  async function render(value: ReportRunResponse): Promise<void> {
    await TestBed.configureTestingModule({ imports: [ReportResultsComponent] }).compileComponents();
    fixture = TestBed.createComponent(ReportResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('response', value);
    requestedPages = [];
    component.pageRequested.subscribe(page => requestedPages.push(page));
    fixture.detectChanges();
  }

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('columns_dimensionsThenMetrics_useTheUiLabels', async () => {
    // GIVEN / WHEN
    await render(response());

    // THEN
    expect(component.columns()).toEqual([
      { key: 'WEEK', header: 'Semana' },
      { key: 'APPROVAL_RATE', header: 'Tasa de aprobación', align: 'right' },
      { key: 'ACTIVE_STUDENTS', header: 'Alumnos activos', align: 'right' },
    ]);
  });

  it('rows_missingMetricValue_showsTheMissingMark', async () => {
    // GIVEN / WHEN
    await render(response());

    // THEN
    expect(component.rows()).toEqual([
      { WEEK: '2026-W36', APPROVAL_RATE: 75.5, ACTIVE_STUDENTS: 12 },
      { WEEK: '2026-W37', APPROVAL_RATE: 80, ACTIVE_STUDENTS: MISSING_VALUE },
    ]);
  });

  it('render_freshData_showsNoFreshnessWarning', async () => {
    // GIVEN / WHEN
    await render(response());

    // THEN
    expect(text()).not.toContain('desactualizados');
  });

  it('render_staleData_warnsWithTheCutOff', async () => {
    // GIVEN / WHEN
    await render(
      response({
        freshness: { asOf: '2026-10-01T12:00:00Z', stale: true, thresholdMinutes: 15, sources: [] },
      }),
    );

    // THEN
    expect(text()).toContain('Datos posiblemente desactualizados');
    expect(text()).toContain('15 minutos');
  });

  it('render_noSourcePublishedYet_saysSo', async () => {
    // GIVEN / WHEN
    await render(
      response({ freshness: { asOf: null, stale: true, thresholdMinutes: 15, sources: [] } }),
    );

    // THEN
    expect(text()).toContain('Ninguna de las fuentes publicó eventos todavía');
  });

  it('render_unavailableMetrics_listsThemByLabel', async () => {
    // GIVEN / WHEN
    await render(response({ unavailableMetrics: ['DROPOUT_RATE', 'LATE_SUBMISSIONS'] }));

    // THEN
    expect(text()).toContain('Tasa de abandono, Entregas tardías');
  });

  it('render_noRows_showsTheEmptyState', async () => {
    // GIVEN / WHEN
    await render(response({ rows: [], totalElements: 0 }));

    // THEN
    expect(text()).toContain('Sin resultados');
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-table')).toBeNull();
  });

  it('previous_onTheFirstPage_requestsNothing', async () => {
    // GIVEN
    await render(response());

    // WHEN
    component.previous();

    // THEN
    expect(requestedPages).toEqual([]);
  });

  it('next_withMorePages_requestsTheNextOne', async () => {
    // GIVEN: 120 rows of 50 per page -> 3 pages
    await render(response({ totalElements: 120 }));

    // WHEN
    component.next();

    // THEN
    expect(component.totalPages()).toBe(3);
    expect(requestedPages).toEqual([1]);
  });

  it('next_onTheLastPage_requestsNothing', async () => {
    // GIVEN: page 2 of 3
    await render(response({ page: 2, totalElements: 120 }));

    // WHEN
    component.next();

    // THEN
    expect(requestedPages).toEqual([]);
  });

  it('previous_fromALaterPage_requestsThePreviousOne', async () => {
    // GIVEN
    await render(response({ page: 2, totalElements: 120 }));

    // WHEN
    component.previous();

    // THEN
    expect(requestedPages).toEqual([1]);
  });

  it('next_whileLoading_requestsNothing', async () => {
    // GIVEN
    await render(response({ totalElements: 120 }));
    fixture.componentRef.setInput('loading', true);

    // WHEN
    component.next();

    // THEN
    expect(requestedPages).toEqual([]);
  });

  it('totalPages_withNoRows_isOne', async () => {
    // GIVEN / WHEN
    await render(response({ rows: [], totalElements: 0 }));

    // THEN
    expect(component.totalPages()).toBe(1);
  });
});
