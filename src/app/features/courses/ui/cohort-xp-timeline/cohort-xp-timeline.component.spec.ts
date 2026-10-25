import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { RoadmapXpTimeline } from '../../data-access/cohort-progress.models';
import { CohortXpTimelineComponent } from './cohort-xp-timeline.component';

const timeline = (overrides: Partial<RoadmapXpTimeline> = {}): RoadmapXpTimeline => ({
  courseId: 'cohort-1',
  generatedAt: '2026-10-25T18:00:00Z',
  granularity: 'week',
  from: '2026-10-12',
  to: '2026-10-25',
  status: 'AVAILABLE',
  points: [
    { period: '2026-W42', xpTotal: 900, activeStudents: 25 },
    { period: '2026-W43', xpTotal: 1200, activeStudents: 29 },
  ],
  ...overrides,
});

describe('CohortXpTimelineComponent', () => {
  let fixture: ComponentFixture<CohortXpTimelineComponent>;

  const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => el().textContent ?? '';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortXpTimelineComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortXpTimelineComponent);
  });

  function show(inputs: {
    state: 'loading' | 'error' | 'ready';
    timeline?: RoadmapXpTimeline;
    forbidden?: boolean;
  }): void {
    fixture.componentRef.setInput('state', inputs.state);
    fixture.componentRef.setInput('timeline', inputs.timeline);
    fixture.componentRef.setInput('forbidden', inputs.forbidden ?? false);
    fixture.detectChanges();
  }

  it('loading_keepsTheTitleShowsASkeletonAndAnnouncesTheState', () => {
    // GIVEN / WHEN
    show({ state: 'loading' });

    // THEN
    expect(el().querySelector('h3')?.textContent).toContain('XP generada por semana');
    expect(el().querySelector('generic-skeleton')).not.toBeNull();
    expect(el().querySelector('[role="status"]')?.textContent).toContain('Cargando la XP semanal');
    expect(el().querySelector('app-dashboard-accessible-chart')).toBeNull();
  });

  it('ready_available_drawsTheChartWithItsPeriodAndNeverClaimsToFilterTheTab', () => {
    // GIVEN / WHEN
    show({ state: 'ready', timeline: timeline() });

    // THEN
    expect(el().querySelector('app-dashboard-accessible-chart')).not.toBeNull();
    expect(text()).toContain('Últimas 2 semanas, hasta el 25 oct.');
    expect(text()).toContain('No cambia las tarjetas de arriba.');
    expect(text()).toContain('Datos de Roadmap al');
  });

  it('ready_available_namesTheChartAndItsTableWithThePeriod', () => {
    // GIVEN / WHEN
    show({ state: 'ready', timeline: timeline() });

    // THEN: the wrapper uses the caption as the accessible name of the chart and of the table
    const figure = el().querySelector('generic-chart, figure');
    expect(figure?.outerHTML ?? '').toContain('XP generada por semana en las últimas 2 semanas');
  });

  it('ready_available_givesTheTableTheWeekRangeTheXpAndTheActiveStudents', () => {
    // GIVEN
    show({ state: 'ready', timeline: timeline() });

    // WHEN: the person switches to the table
    const tableOption = Array.from(
      el().querySelectorAll<HTMLElement>('button, [role="radio"]'),
    ).find(option => /tabla/i.test(option.textContent ?? ''));
    tableOption?.click();
    fixture.detectChanges();

    // THEN
    const table = (el().querySelector('generic-table')?.textContent ?? '').replace(/\s+/g, ' ');
    expect(table).toContain('Semana 43 (19 oct – 25 oct)');
    expect(table).toContain('1.200');
    expect(table).toContain('Alumnos activos');
    expect(table).toContain('29');
  });

  it('ready_noData_saysThereIsNoXpInsteadOfDrawingZeros', () => {
    // GIVEN
    show({ state: 'ready', timeline: timeline({ status: 'NO_DATA', points: [] }) });

    // THEN
    expect(text()).toContain('Todavía no hay XP en estas semanas');
    expect(el().querySelector('app-dashboard-accessible-chart')).toBeNull();
  });

  it('ready_insufficientSample_explainsTheRuleAndDrawsNothing', () => {
    // GIVEN
    const hidden = timeline({
      status: 'INSUFFICIENT_SAMPLE',
      points: [{ period: '2026-W43', xpTotal: null, activeStudents: null }],
    });

    // WHEN
    show({ state: 'ready', timeline: hidden });

    // THEN
    expect(text()).toContain('Serie no disponible por la regla de muestra mínima');
    expect(el().querySelector('app-dashboard-accessible-chart')).toBeNull();
  });

  it('ready_unreadablePoints_saysSoInsteadOfDrawingThem', () => {
    // GIVEN
    const odd = timeline({ points: [{ period: 'semana-43', xpTotal: 5, activeStudents: 1 }] });

    // WHEN
    show({ state: 'ready', timeline: odd });

    // THEN
    expect(text()).toContain('No pudimos leer la serie');
    expect(el().querySelector('app-dashboard-accessible-chart')).toBeNull();
  });

  it('error_offersARetryThatAsksThePageToReadAgain', () => {
    // GIVEN
    show({ state: 'error' });
    let retries = 0;
    fixture.componentInstance.retry.subscribe(() => retries++);

    // WHEN
    el().querySelector<HTMLButtonElement>('app-error-state button')?.click();

    // THEN
    expect(text()).toContain('No pudimos cargar la XP semanal');
    expect(retries).toBe(1);
  });

  it('error_forbidden_saysItAndOffersNoRetry', () => {
    // GIVEN / WHEN
    show({ state: 'error', forbidden: true });

    // THEN
    expect(text()).toContain('No tenés acceso a la XP semanal');
    expect(el().querySelector('app-error-state button')).toBeNull();
  });
});
