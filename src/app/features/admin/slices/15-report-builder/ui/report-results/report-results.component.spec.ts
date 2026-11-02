import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
import { I18nPort } from '../../../../../../core/i18n';
import { provideSwitchableI18n } from '../../../../../../core/i18n/i18n-testing';

import { ReportRunResponse } from '../../../../data-access/reports.models';
import { MISSING_VALUE, ReportResultsComponent } from './report-results.component';

const response = (overrides: Partial<ReportRunResponse> = {}): ReportRunResponse => ({
  metrics: ['APPROVAL_RATE', 'ACTIVE_STUDENTS'],
  groupBy: ['WEEK'],
  rows: [
    { dimensions: { WEEK: '2026-09-07' }, values: { APPROVAL_RATE: 75.5, ACTIVE_STUDENTS: 12 } },
    { dimensions: { WEEK: '2026-09-14' }, values: { APPROVAL_RATE: 80 } },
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
    await TestBed.configureTestingModule({
      imports: [ReportResultsComponent],
      providers: [provideSwitchableI18n(), provideSystemSettingsTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(ReportResultsComponent);
    const i18n = TestBed.inject(I18nPort);
    vi.spyOn(i18n, 'has').mockImplementation(key => i18n.t(key) !== key);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('response', value);
    requestedPages = [];
    component.pageRequested.subscribe(page => requestedPages.push(page));
    fixture.detectChanges();
  }

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('language_changed_translatesHeadersRiskAndCoursePlaceholders', async () => {
    // GIVEN
    await render(
      response({
        groupBy: ['RISK_LEVEL', 'COURSE'],
        rows: [
          { dimensions: { RISK_LEVEL: 'RED', COURSE: 'unknown-course' }, values: {} },
          { dimensions: { RISK_LEVEL: 'GREEN', COURSE: 'ALL' }, values: {} },
        ],
      }),
    );

    // WHEN
    await TestBed.inject(I18nPort).setLang('en');

    // THEN
    expect(component.columns()[0].header).toBe('Risk level');
    expect(component.columns()[2].header).toBe('Pass rate');
    expect(component.rows()[0]['RISK_LEVEL']).toBe('High risk');
    expect(component.rows()[0]['COURSE']).toBe('Unnamed course');
    expect(component.rows()[1]['COURSE']).toBe('All courses');
  });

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
      { WEEK: '2026-09-07', APPROVAL_RATE: 75.5, ACTIVE_STUDENTS: 12 },
      { WEEK: '2026-09-14', APPROVAL_RATE: 80, ACTIVE_STUDENTS: MISSING_VALUE },
    ]);
  });

  it('rows_nullMetricValue_showsTheMissingMark', async () => {
    // GIVEN: the backend sends null when a metric has no data for a group
    // WHEN
    await render(
      response({
        rows: [
          {
            dimensions: { WEEK: '2026-09-07' },
            values: { APPROVAL_RATE: null, ACTIVE_STUDENTS: 0 },
          },
        ],
        totalElements: 1,
      }),
    );

    // THEN: null is "no data", while a real zero stays a zero
    expect(component.rows()).toEqual([
      { WEEK: '2026-09-07', APPROVAL_RATE: MISSING_VALUE, ACTIVE_STUDENTS: 0 },
    ]);
    expect(text()).toContain(MISSING_VALUE);
    expect(text()).not.toContain('null');
  });

  it('render_freshData_showsNoFreshnessWarning', async () => {
    // GIVEN / WHEN
    await render(response());

    // THEN
    expect(text()).not.toContain('desactualizados');
    expect(text()).not.toContain('sin novedades');
  });

  it('render_staleData_warnsWithTheCutOff', async () => {
    // GIVEN / WHEN
    await render(
      response({
        freshness: {
          asOf: '2026-10-01T12:00:00Z',
          stale: true,
          thresholdMinutes: 15,
          sources: [
            { sourceTeam: 'T03', status: 'STALE', lastEventAt: null, minutesSinceLastEvent: 90 },
          ],
        },
      }),
    );

    // THEN: one callout with the unicode cut-off and the human duration of the late source
    expect(text()).toContain('Datos posiblemente desactualizados');
    expect(text()).toContain('01/10/2026 09:00');
    expect(text()).toContain('15 minutos');
    expect(text()).toContain('Desafíos (hace 2 h)');
    expect(text()).not.toContain('T03');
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
    expect(text()).toContain('Métricas sin datos todavía');
    expect(text()).toContain(
      'Las siguientes métricas aún no se encuentran disponibles para este período o integración: Tasa de abandono, Entregas tardías.',
    );
    expect(text()).not.toMatch(/\bT\d{2}\b/);
  });

  it('render_staleAndUnavailable_showsOneConsolidatedCallout', async () => {
    // GIVEN / WHEN: stale data and unavailable metrics overlap
    await render(
      response({
        unavailableMetrics: ['DROPOUT_RATE'],
        freshness: {
          asOf: '2026-10-01T12:00:00Z',
          stale: true,
          thresholdMinutes: 30,
          sources: [
            { sourceTeam: 'T03', status: 'STALE', lastEventAt: null, minutesSinceLastEvent: 180 },
          ],
        },
      }),
    );

    // THEN: a single callout says both stories instead of two warnings
    const callouts = (fixture.nativeElement as HTMLElement).querySelectorAll('generic-callout');
    expect(callouts.length).toBe(1);
    expect(text()).toContain('Datos posiblemente desactualizados');
    expect(text()).toContain('Tasa de abandono');
  });

  describe('survey metrics', () => {
    const surveyRun = (overrides: Partial<ReportRunResponse> = {}): ReportRunResponse =>
      response({
        metrics: ['CSAT_SATISFIED_PCT', 'SURVEY_RESPONSES'],
        groupBy: [],
        rows: [{ dimensions: {}, values: { CSAT_SATISFIED_PCT: null, SURVEY_RESPONSES: null } }],
        totalElements: 1,
        ...overrides,
      });

    it('render_ungroupedSurveyRun_explainsTheEmptyCellsThePeriodAndTheTotal', async () => {
      // GIVEN / WHEN
      await render(surveyRun());

      // THEN
      expect(text()).toContain('Sobre las métricas de encuesta');
      expect(text()).toContain('solo si su encuesta ya cerró');
      expect(text()).toContain('regla PAR-18');
      expect(text()).toContain('El período del reporte no se aplica');
      expect(text()).toContain(
        'Sin agrupar, el total suma solo los cursos que muestran sus valores',
      );
      expect(component.rows()).toEqual([
        { CSAT_SATISFIED_PCT: MISSING_VALUE, SURVEY_RESPONSES: MISSING_VALUE },
      ]);
    });

    it('render_surveyRunGroupedByCourse_leavesOutTheTotalSentence', async () => {
      // GIVEN / WHEN
      await render(
        surveyRun({
          groupBy: ['COURSE'],
          rows: [{ dimensions: { COURSE: 'c-1' }, values: { SURVEY_RESPONSES: 8 } }],
        }),
      );

      // THEN
      expect(text()).toContain('Sobre las métricas de encuesta');
      expect(text()).toContain('El período del reporte no se aplica');
      expect(text()).not.toContain('Sin agrupar, el total suma');
    });

    it('render_surveyRunWithoutRows_stillExplainsWhyItIsEmpty', async () => {
      // GIVEN / WHEN
      await render(surveyRun({ rows: [], totalElements: 0 }));

      // THEN
      expect(text()).toContain('Sin resultados');
      expect(text()).toContain('solo si su encuesta ya cerró');
    });

    it('render_runWithoutSurveyMetrics_showsNoSurveyNotice', async () => {
      // GIVEN / WHEN
      await render(response());

      // THEN
      expect(component.surveyNotice()).toBeNull();
      expect(text()).not.toContain('Sobre las métricas de encuesta');
    });

    it('language_changed_translatesTheSurveyNotice', async () => {
      // GIVEN
      await render(surveyRun());

      // WHEN
      await TestBed.inject(I18nPort).setLang('en');
      fixture.detectChanges();

      // THEN
      expect(component.surveyNotice()?.title).toBe('About the survey metrics');
      expect(text()).toContain('The report period does not apply');
    });
  });

  it('render_noRows_showsTheEmptyState', async () => {
    // GIVEN / WHEN
    await render(response({ rows: [], totalElements: 0 }));

    // THEN
    expect(text()).toContain('Sin resultados');
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-table')).toBeNull();
  });

  it('requestPage_onTheFirstPage_askingForThePreviousOne_requestsNothing', async () => {
    // GIVEN
    await render(response());

    // WHEN
    component.requestPage(-1);

    // THEN
    expect(requestedPages).toEqual([]);
  });

  it('requestPage_withMorePages_requestsThatPage', async () => {
    // GIVEN: 120 rows of 50 per page -> 3 pages
    await render(response({ totalElements: 120 }));

    // WHEN
    component.requestPage(1);

    // THEN
    expect(component.totalPages()).toBe(3);
    expect(requestedPages).toEqual([1]);
  });

  it('requestPage_pastTheLastPage_requestsNothing', async () => {
    // GIVEN: page 2 of 3
    await render(response({ page: 2, totalElements: 120 }));

    // WHEN
    component.requestPage(3);

    // THEN
    expect(requestedPages).toEqual([]);
  });

  it('requestPage_theCurrentPage_requestsNothing', async () => {
    // GIVEN
    await render(response({ page: 2, totalElements: 120 }));

    // WHEN
    component.requestPage(2);

    // THEN
    expect(requestedPages).toEqual([]);
  });

  it('requestPage_whileLoading_stillRequestsThatPage', async () => {
    // GIVEN: the pager moves on click, so ignoring it would leave the pager and the rows apart
    await render(response({ totalElements: 120 }));
    fixture.componentRef.setInput('loading', true);

    // WHEN
    component.requestPage(2);

    // THEN
    expect(requestedPages).toEqual([2]);
  });

  it('render_severalPages_showsTheKitPagerCentered', async () => {
    // GIVEN / WHEN
    await render(response({ totalElements: 120 }));

    // THEN
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('generic-pagination.pager')).not.toBeNull();
    expect(host.querySelector('nav.pager generic-button')).toBeNull();
  });

  it('render_singlePage_hidesThePager', async () => {
    // GIVEN / WHEN
    await render(response({ totalElements: 10 }));

    // THEN
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-pagination')).toBeNull();
  });

  it('totalPages_withNoRows_isOne', async () => {
    // GIVEN / WHEN
    await render(response({ rows: [], totalElements: 0 }));

    // THEN
    expect(component.totalPages()).toBe(1);
  });

  it('render_freshnessNotReported_showsNoFreshnessNoticeWithoutBreaking', async () => {
    // GIVEN / WHEN: ReportRunResponseDto.freshness has no default in the backend
    await render(response({ freshness: null }));

    // THEN
    expect(text()).not.toContain('Frescura no informada');
    expect(text()).not.toContain('desactualizados');
  });

  it('render_rows_offersNoClientSideSearch', async () => {
    // GIVEN / WHEN
    await render(response());

    // THEN: the table only holds one backend page, so a search box would mislead
    expect((fixture.nativeElement as HTMLElement).querySelector('input[type="search"]')).toBeNull();
  });

  it('rows_groupedByRiskLevel_showTheRiskLabels', async () => {
    // GIVEN / WHEN
    await render(
      response({
        groupBy: ['RISK_LEVEL'],
        metrics: ['ACTIVE_STUDENTS'],
        rows: [
          { dimensions: { RISK_LEVEL: 'RED' }, values: { ACTIVE_STUDENTS: 3 } },
          { dimensions: { RISK_LEVEL: 'UNKNOWN' }, values: { ACTIVE_STUDENTS: 1 } },
          { dimensions: {}, values: { ACTIVE_STUDENTS: 2 } },
        ],
      }),
    );

    // THEN: known levels translated, an unexpected value shown as is, a missing one marked
    expect(component.rows().map(row => row['RISK_LEVEL'])).toEqual([
      'Riesgo alto',
      'UNKNOWN',
      MISSING_VALUE,
    ]);
  });

  it('rows_groupedByCourse_showTheCourseNameOrSayItIsUnnamed_neverAPieceOfTheId', async () => {
    // GIVEN / WHEN
    const c1 = '0776184b-9e91-4a76-b1b3-759eb057f97a';
    const c2 = '34f19b88-1065-4f46-813c-74cf47113115';
    await render(
      response({
        groupBy: ['COURSE'],
        metrics: ['ACTIVE_STUDENTS'],
        rows: [
          { dimensions: { COURSE: c1 }, values: { ACTIVE_STUDENTS: 18 } },
          { dimensions: { COURSE: c2 }, values: { ACTIVE_STUDENTS: 9 } },
          { dimensions: {}, values: { ACTIVE_STUDENTS: 2 } },
        ],
      }),
    );
    fixture.componentRef.setInput('courseNames', new Map([[c1, 'Programación IV']]));
    fixture.detectChanges();

    // THEN: resolved courses show their name, unresolved ones say they have none, missing ones show MISSING_VALUE
    expect(component.rows().map(row => row['COURSE'])).toEqual([
      'Programación IV',
      'Curso sin nombre',
      MISSING_VALUE,
    ]);
  });

  it('rows_groupedByCourse_sentinelAll_showsTodosLosCursos', async () => {
    // GIVEN / WHEN: the backend returns 'ALL' for a platform-wide course dimension
    await render(
      response({
        groupBy: ['COURSE'],
        metrics: ['ACTIVE_STUDENTS'],
        rows: [
          { dimensions: { COURSE: 'ALL' }, values: { ACTIVE_STUDENTS: 50 } },
          { dimensions: { COURSE: ' all ' }, values: { ACTIVE_STUDENTS: 25 } },
        ],
      }),
    );

    // THEN: 'ALL' (case-insensitive and trimmed) resolves to 'Todos los cursos'
    expect(component.rows().map(row => row['COURSE'])).toEqual([
      'Todos los cursos',
      'Todos los cursos',
    ]);
  });

  it('rows_groupedByCourse_trimsWhitespaceBeforeResolvingName', async () => {
    // GIVEN
    const courseId = '0776184b-9e91-4a76-b1b3-759eb057f97a';
    await render(
      response({
        groupBy: ['COURSE'],
        metrics: ['ACTIVE_STUDENTS'],
        rows: [{ dimensions: { COURSE: `  ${courseId}  ` }, values: { ACTIVE_STUDENTS: 10 } }],
      }),
    );
    fixture.componentRef.setInput('courseNames', new Map([[courseId, 'Programación IV']]));
    fixture.detectChanges();

    // THEN: whitespace is sanitized and the name resolves correctly
    expect(component.rows()[0]['COURSE']).toBe('Programación IV');
  });

  it('rows_groupedByChallenge_showTheTitleOrSayItIsUnidentified_neverTheId', async () => {
    // GIVEN
    const named = '9b2f0d6e-3c1a-4f8e-a2b4-6d7c8e9f0a1b';
    const unnamed = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
    await render(
      response({
        groupBy: ['CHALLENGE'],
        metrics: ['ACTIVE_STUDENTS'],
        rows: [
          { dimensions: { CHALLENGE: ` ${named} ` }, values: { ACTIVE_STUDENTS: 7 } },
          { dimensions: { CHALLENGE: unnamed }, values: { ACTIVE_STUDENTS: 4 } },
          { dimensions: { CHALLENGE: 'UNKNOWN' }, values: { ACTIVE_STUDENTS: 2 } },
          { dimensions: { CHALLENGE: ' unknown ' }, values: { ACTIVE_STUDENTS: 1 } },
          { dimensions: {}, values: { ACTIVE_STUDENTS: 1 } },
        ],
      }),
    );

    // WHEN
    fixture.componentRef.setInput('challengeNames', new Map([[named, 'Recursión']]));
    fixture.detectChanges();

    // THEN: a resolved title; untitled and UNKNOWN share one placeholder; a missing value is marked
    expect(component.rows().map(row => row['CHALLENGE'])).toEqual([
      'Recursión',
      'Desafío sin identificar',
      'Desafío sin identificar',
      'Desafío sin identificar',
      MISSING_VALUE,
    ]);
  });

  it('language_changed_translatesTheChallengePlaceholder', async () => {
    // GIVEN
    await render(
      response({
        groupBy: ['CHALLENGE'],
        metrics: ['ACTIVE_STUDENTS'],
        rows: [
          { dimensions: { CHALLENGE: 'b6c0e3b7-b776-41a0-9ea9-d12681b0cfe9' }, values: {} },
          { dimensions: { CHALLENGE: 'UNKNOWN' }, values: {} },
        ],
      }),
    );

    // WHEN
    await TestBed.inject(I18nPort).setLang('en');

    // THEN
    expect(component.rows().map(row => row['CHALLENGE'])).toEqual([
      'Unidentified challenge',
      'Unidentified challenge',
    ]);
  });
});
