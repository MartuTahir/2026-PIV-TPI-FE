import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../../core/services/toast.service';
import { ReviewMark } from '../../data-access/review-marks.models';
import { ReviewMarksService } from '../../data-access/review-marks.service';
import { TimelineItem } from '../../evidence-panel.models';
import { EvidencePanelService } from '../../evidence-panel.service';
import { EvidenceReviewMarksComponent } from '../evidence-review-marks/evidence-review-marks.component';
import { EvidenceTimelineSnapshot } from '../../data-access/evidence-timeline-snapshot';
import { EvidenceAttemptInfoService } from '../../data-access/evidence-attempt-info.service';
import { EvidenceTimelineSnapshotStub } from '../../data-access/evidence-timeline-snapshot.testing';
import { EVIDENCE_TELEMETRY_CONFIG } from '../../data-access/evidence-telemetry-query';
import { EvidencePanelPageComponent } from './evidence-panel-page.component';
import { CohortGradesService } from '../../../../../courses/data-access/cohort-grades.service';
import {
  BreadcrumbService,
  ParentCrumb,
} from '../../../../../../core/layout/breadcrumb/breadcrumb.service';
import {
  CourseGradeBreakdown,
  CourseGradeAttempt,
  GradeBreakdownContext,
} from '../../../../../courses/data-access/cohort-grades.models';

/**
 * The page component's real wiring: the state must reach `ready` from the summary
 * alone (never from the timeline items, which load only once the state is ready),
 * and the first timeline page must be requested exactly once.
 */
describe('EvidencePanelPageComponent', () => {
  const summary = {
    attemptId: 'intento-1',
    sessions: [
      {
        sessionId: 's-1',
        state: 'ENDED',
        startedAt: '2026-01-01T00:00:00Z',
        endedAt: null,
        chainVerdict: 'OK',
      },
    ],
    chainVerdict: 'OK',
    gaps: [],
    flags: [],
    capturers: [],
    confidenceCounts: { ATTESTED: 2, CORROBORATED: 0, CLIENT_REPORTED: 1 },
    anchors: [],
  };

  const serviceStub = {
    summaryValue: undefined as unknown,
    summaryError: undefined as unknown,
    select: vi.fn(),
    reload: vi.fn(),
    setTimelineQuery: vi.fn(),
    clearTimelineQuery: vi.fn(),
    timelinePageValue: undefined as unknown,
    timelinePageError: undefined as unknown,
    payloadValue: undefined as unknown,
    payloadError: undefined as unknown,
    auditValue: undefined as unknown,
    auditError: undefined as unknown,
    selectDetailEvent: vi.fn(),
    clearDetailEvent: vi.fn(),
    reloadDetail: vi.fn(),
  };

  const attempt = (attemptId: string, attemptNumber: number): CourseGradeAttempt => ({
    attemptId,
    attemptNumber,
    category: 'NORMAL',
    status: 'COMPLETED',
    score: null,
    verdict: null,
    late: false,
    closureReason: null,
    startedAt: null,
    submittedAt: null,
    completedAt: null,
    evaluatedAt: null,
    durationMinutes: null,
    resolutionDurationSeconds: null,
  });
  let breakdown: CourseGradeBreakdown | undefined;
  let breakdownContext: (() => GradeBreakdownContext | undefined) | undefined;
  const gradesStub = {
    breakdown: (
      context: () => GradeBreakdownContext | undefined,
    ): { hasValue: () => boolean; value: () => CourseGradeBreakdown | undefined } => {
      breakdownContext = context;
      return { hasValue: () => breakdown !== undefined, value: () => breakdown };
    },
  };

  let fixture: ComponentFixture<EvidencePanelPageComponent>;
  let snapshot: EvidenceTimelineSnapshotStub;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const hostElement = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    vi.clearAllMocks();
    serviceStub.summaryValue = undefined;
    serviceStub.summaryError = undefined;
    breakdown = undefined;
    breakdownContext = undefined;
    snapshot = new EvidenceTimelineSnapshotStub();
    TestBed.overrideComponent(EvidencePanelPageComponent, {
      set: {
        providers: [
          { provide: EvidenceTimelineSnapshot, useValue: snapshot },
          EvidenceAttemptInfoService,
        ],
      },
    });
    TestBed.configureTestingModule({
      imports: [EvidencePanelPageComponent],
      providers: [
        { provide: EvidencePanelService, useValue: serviceStub },
        { provide: CohortGradesService, useValue: gradesStub },
        provideSpanishI18n(),
        provideRouter(
          [
            {
              path: 'challenges/practical/attempts/:intentoId/evidence',
              component: EvidencePanelPageComponent,
            },
          ],
          withComponentInputBinding(),
        ),
        { provide: EVIDENCE_TELEMETRY_CONFIG, useValue: { enabled: false } },
      ],
    });
    fixture = TestBed.createComponent(EvidencePanelPageComponent);
    fixture.componentRef.setInput('intentoId', 'intento-1');
  });

  it('opens the selected attempt outside the course layout and restores the same student on return', async () => {
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(
      '/challenges/practical/attempts/intento-2/evidence?cohortId=course-1&studentId=student-1&challengeId=challenge-1',
      EvidencePanelPageComponent,
    );
    expect(page.intentoId()).toBe('intento-2');
    expect(serviceStub.select).toHaveBeenCalledWith('intento-2');
    expect(harness.routeNativeElement?.querySelector('a')?.getAttribute('href')).toBe(
      '/courses/course-1/grades?studentId=student-1&challengeId=challenge-1',
    );
    const back = harness.routeNativeElement?.querySelector('app-back-link a');
    expect(back?.textContent?.trim()).toBe('Volver al desglose del alumno');
    expect(back?.querySelector('generic-icon')).not.toBeNull();
  });

  it('keeps its header and back link when it stands alone', () => {
    serviceStub.summaryValue = summary;
    fixture.componentRef.setInput('cohortId', 'course-1');
    fixture.componentRef.setInput('studentId', 'student-1');
    fixture.componentRef.setInput('challengeId', 'challenge-1');

    fixture.detectChanges();

    expect(hostElement().querySelector('app-back-link')).not.toBeNull();
    expect(nativeText()).toContain('Proceso de resolución');
  });

  it('offers the challenge tab only when it stands alone, since the review already shows it', () => {
    serviceStub.summaryValue = summary;
    fixture.detectChanges();
    expect(hostElement().querySelector('#professor-review-tab-challenge')).not.toBeNull();

    fixture.componentRef.setInput('embedded', true);
    fixture.detectChanges();
    expect(hostElement().querySelector('#professor-review-tab-challenge')).toBeNull();
    expect(hostElement().querySelector('#professor-review-panel-challenge')).toBeNull();
  });

  it('hides its back link and its page header when it is embedded in the teacher review', () => {
    serviceStub.summaryValue = summary;
    fixture.componentRef.setInput('embedded', true);
    fixture.componentRef.setInput('cohortId', 'course-1');
    fixture.componentRef.setInput('studentId', 'student-1');
    fixture.componentRef.setInput('challengeId', 'challenge-1');

    fixture.detectChanges();

    expect(hostElement().querySelector('app-back-link')).toBeNull();
    expect(hostElement().querySelector('app-evidence-summary-header h1')).toBeNull();
    expect(nativeText()).not.toContain('Proceso de resolución');
    // The panel itself still loads for the attempt it was given.
    expect(snapshot.select).toHaveBeenCalledWith('intento-1');
  });

  it('links every attempt of the student at the challenge, keeping the course context', async () => {
    breakdown = {
      studentId: 'student-1',
      finalScore: null,
      status: 'IN_PROGRESS',
      rule: 'AVERAGE_MANDATORY',
      approvalThreshold: 60,
      calculatedAt: null,
      challenges: [
        {
          challengeId: 'challenge-1',
          title: 'Loops TP',
          contentType: 'PRACTICAL',
          mandatory: true,
          weight: 1,
          approvalThreshold: 60,
          bestScore: 80,
          countedScore: 80,
          countedAttemptId: 'intento-1',
          verdict: 'PASSED',
          status: 'COMPLETED',
          attemptsUsed: 2,
          attemptsLeft: 0,
          pendingCorrection: false,
          attempts: [attempt('intento-2', 2), attempt('intento-1', 1)],
        },
      ],
    };
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(
      '/challenges/practical/attempts/intento-2/evidence?cohortId=course-1&studentId=student-1&challengeId=challenge-1',
      EvidencePanelPageComponent,
    );

    const context = breakdownContext?.();
    expect(context?.cohortId).toBe('course-1');
    expect(context?.studentId).toBe('student-1');
    expect(context?.columns.map(column => column.challengeId)).toEqual(['challenge-1']);
    const nav = harness.routeNativeElement?.querySelector('app-evidence-attempt-tabs nav');
    expect(nav?.getAttribute('aria-label')).toBe('Intentos del alumno en este desafío');
    const links = Array.from(
      harness.routeNativeElement?.querySelectorAll<HTMLAnchorElement>(
        'app-evidence-attempt-tabs a',
      ) ?? [],
    );
    expect(links.map(link => link.textContent?.trim())).toEqual([
      'Intento 1 · Cuenta para la nota',
      'Intento 2',
    ]);
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/challenges/practical/attempts/intento-1/evidence?cohortId=course-1&studentId=student-1&challengeId=challenge-1',
      '/challenges/practical/attempts/intento-2/evidence?cohortId=course-1&studentId=student-1&challengeId=challenge-1',
    ]);
    expect(links.map(link => link.getAttribute('aria-current'))).toEqual([null, 'page']);
  });

  it('tells attempts apart by when they started when they all carry the same number', async () => {
    const started = (id: string, startedAt: string): CourseGradeAttempt => ({
      ...attempt(id, 1),
      startedAt,
    });
    breakdown = {
      studentId: 'student-1',
      finalScore: null,
      status: 'IN_PROGRESS',
      rule: 'AVERAGE_MANDATORY',
      approvalThreshold: 60,
      calculatedAt: null,
      challenges: [
        {
          challengeId: 'challenge-1',
          title: 'Loops TP',
          contentType: 'PRACTICAL',
          mandatory: true,
          weight: 1,
          approvalThreshold: 60,
          bestScore: 80,
          countedScore: 80,
          countedAttemptId: 'tarde',
          verdict: 'PASSED',
          status: 'COMPLETED',
          attemptsUsed: 3,
          attemptsLeft: 0,
          pendingCorrection: false,
          attempts: [
            started('tarde', '2026-10-24T22:30:00Z'),
            started('temprano', '2026-10-24T10:00:00Z'),
            started('medio', '2026-10-24T15:00:00Z'),
          ],
        },
      ],
    };
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(
      '/challenges/practical/attempts/medio/evidence?cohortId=course-1&studentId=student-1&challengeId=challenge-1',
      EvidencePanelPageComponent,
    );

    const links = Array.from(
      harness.routeNativeElement?.querySelectorAll<HTMLAnchorElement>(
        'app-evidence-attempt-tabs a',
      ) ?? [],
    );
    expect(links.map(link => link.getAttribute('href')?.split('/')[4])).toEqual([
      'temprano',
      'medio',
      'tarde',
    ]);
    const labels = links.map(link => link.textContent?.trim() ?? '');
    expect(labels[0]).toMatch(/^Intento 1 · /);
    expect(labels[1]).toMatch(/^Intento 2 · /);
    expect(labels[2]).toMatch(/^Intento 3 · .*Cuenta para la nota$/);
    expect(new Set(labels).size).toBe(3);
  });

  it('asks for no other attempts without the course context', () => {
    fixture.detectChanges();
    expect(breakdownContext?.()).toBeUndefined();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-evidence-attempt-tabs')).toBeNull();
  });

  it('reaches ready and loads the timeline from the summary alone', () => {
    serviceStub.summaryValue = summary;

    fixture.detectChanges();

    // Regression for the deadlock: the state is ready and a page was requested
    // without any timeline item existing beforehand.
    expect(snapshot.select).toHaveBeenCalledWith('intento-1');
    expect(serviceStub.setTimelineQuery).not.toHaveBeenCalled();
    expect(nativeText()).toContain('Proceso de resolución');
    expect(nativeText()).not.toContain('Cadena continua');
  });

  it('does not loop when the attempt is ready but has no events', () => {
    serviceStub.summaryValue = summary;

    fixture.detectChanges();

    // A ready attempt whose first page is empty must request exactly one page.
    const calls = snapshot.select.mock.calls.length;
    fixture.detectChanges();
    expect(snapshot.select).toHaveBeenCalledTimes(calls);
    expect(serviceStub.setTimelineQuery).not.toHaveBeenCalled();
  });

  it('shows the forbidden state for an ApiError carrying access-denied', () => {
    // The real rejection is an ApiError: the status lives under `problem.status`,
    // not on the error itself. Reading `error.status` would leave the panel
    // stuck in `loading`.
    serviceStub.summaryError = {
      slug: 'access-denied',
      problem: { status: 403, type: 'https://tpi.utn.frc/errors/access-denied' },
    };

    fixture.detectChanges();

    expect(nativeText()).toContain('No tenés acceso');
    expect(serviceStub.setTimelineQuery).not.toHaveBeenCalled();
  });

  it('shows the disabled state for a retryable assessment-disabled ApiError', () => {
    serviceStub.summaryError = {
      slug: 'assessment-disabled',
      problem: { status: 503, type: 'https://tpi.utn.frc/errors/assessment-disabled' },
    };

    fixture.detectChanges();

    expect(nativeText()).toContain('deshabilitado');
    expect(nativeText()).toContain('Reintentar');
  });

  it('shows the not-found state for an attempt-not-found ApiError', () => {
    serviceStub.summaryError = {
      slug: 'attempt-not-found',
      problem: { status: 404, type: 'https://tpi.utn.frc/errors/attempt-not-found' },
    };

    fixture.detectChanges();

    expect(nativeText()).toContain('Intento no encontrado');
  });

  it('shows the empty state when the attempt has no sessions', () => {
    serviceStub.summaryValue = { ...summary, sessions: [] };

    fixture.detectChanges();

    expect(nativeText()).toContain('Sin evidencia');
  });

  it('keeps counting the duration of a session in progress while the page is open', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    try {
      vi.setSystemTime(new Date('2026-01-01T00:01:00Z'));
      serviceStub.summaryValue = {
        ...summary,
        sessions: [{ ...summary.sessions[0], state: 'ACTIVE' }],
      };
      fixture.detectChanges();
      const component = fixture.componentInstance;
      expect(component.durationValue()).toBe('1 min 0 s');

      vi.advanceTimersByTime(5000);

      expect(component.durationValue()).toBe('1 min 5 s');
      expect(component.durationHint()).toBe('Una sesión sigue en curso');
    } finally {
      fixture.destroy();
      vi.useRealTimers();
    }
  });

  it('offers recovery for an unexpected summary error and reloads without stale timeline items', () => {
    serviceStub.summaryError = { status: 500 };
    fixture.detectChanges();
    expect(nativeText()).toContain('Reintentar');
    const retry = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'generic-button button',
    );
    expect(retry).not.toBeNull();
    retry!.click();
    expect(serviceStub.reload).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.items()).toEqual([]);
  });

  it('does not request pages or detail when the route has no attempt', () => {
    fixture.componentRef.setInput('intentoId', undefined);
    fixture.detectChanges();
    fixture.componentInstance.loadNextPage();
    fixture.componentInstance.onDetailRequested({
      eventId: 'evt-1',
    } as import('../../evidence-panel.models').TimelineItem);
    expect(serviceStub.setTimelineQuery).not.toHaveBeenCalled();
    expect(serviceStub.selectDetailEvent).not.toHaveBeenCalled();
  });

  it('locates telemetry references without eager payload reads, clearing filters for a fresh search', () => {
    serviceStub.summaryValue = summary;
    fixture.detectChanges();
    const title = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '#evidence-timeline-title',
    )!;
    title.scrollIntoView = vi.fn();
    const component = fixture.componentInstance;
    component.onTelemetryReference('../invalid');
    expect(component.highlightEventId()).toBeNull();
    component.typeFilter.set('FILE_CHANGED');
    component.confidenceFilter.set('ATTESTED');
    const eventId = '11111111-1111-4111-8111-111111111111';
    component.onTelemetryReference(eventId);
    expect(component.highlightEventId()).toBe(eventId);
    expect(component.typeFilter()).toBeNull();
    expect(component.confidenceFilter()).toBeNull();
    expect(component.chartSelection()).toEqual({ type: null, eventId });
    expect(component.selectionLabel()).toContain('Evento vinculado');
    fixture.detectChanges();
    expect(component.activeTab()).toBe('summary');
    expect(title.scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
    expect(serviceStub.selectDetailEvent).not.toHaveBeenCalled();
    component.onTelemetryReference(eventId);
    expect(serviceStub.selectDetailEvent).not.toHaveBeenCalled();
  });

  it('keeps the full capture and mark components mounted while switching accessible panels', () => {
    serviceStub.summaryValue = summary;
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance;
    const timeline = root.querySelector('app-evidence-timeline');
    const marks = root.querySelector('app-evidence-review-marks');
    expect(root.querySelectorAll('[role="tab"]').length).toBe(6);
    expect(root.querySelectorAll('[role="tabpanel"]:not([hidden])').length).toBe(1);
    const summaryPanel = root.querySelector('#professor-review-panel-summary');
    expect(summaryPanel?.querySelector('app-evidence-challenge-info')).toBeNull();
    expect(summaryPanel?.querySelector('generic-disclosure')).toBeNull();
    expect(summaryPanel?.querySelector('app-evidence-telemetry')).not.toBeNull();
    // The trail lives with the overview, so the professor reads the process in one place.
    expect(summaryPanel?.querySelector('app-evidence-timeline')).toBe(timeline);
    expect(
      Array.from(summaryPanel?.querySelectorAll('.stat-band generic-stat') ?? []).map(stat =>
        stat.querySelector('.tpi-k')?.textContent?.trim(),
      ),
    ).toEqual([
      'Duración de sesión',
      'Actividad capturada',
      'Cambios de archivos',
      'Para mirar en contexto',
    ]);
    expect(root.querySelector('.stat-band')?.textContent).toContain('1 sesión registrada');
    expect(root.querySelector('.stat-band')?.textContent).toContain('Sin señales');
    expect(
      Array.from(root.querySelectorAll('[role="tab"]')).map(tab => tab.textContent?.trim()),
    ).toEqual([
      'Explorar proceso',
      'Desafío y entrega',
      'Comparación',
      'Origen y proceso',
      'Defensa oral',
      'Mis marcas 0',
    ]);
    expect(root.querySelector('#review-mark-form-title')).not.toBeNull();
    expect(root.querySelector('.marks__form')?.closest('generic-disclosure')).toBeNull();
    expect(root.querySelector<HTMLElement>('#professor-review-panel-marks')?.hidden).toBe(true);
    component.openTab('marks');
    fixture.detectChanges();
    expect(root.querySelector('app-evidence-timeline')).toBe(timeline);
    expect(root.querySelector('app-evidence-review-marks')).toBe(marks);
    for (const tab of root.querySelectorAll('[role="tab"]')) {
      const panel = root.querySelector('#' + tab.getAttribute('aria-controls'));
      expect(panel?.getAttribute('aria-labelledby')).toBe(tab.id);
    }
    component.openTab('summary');
    fixture.detectChanges();
    expect(root.querySelector('app-evidence-timeline')).toBe(timeline);
    expect(root.querySelector('app-evidence-review-marks')).toBe(marks);
    fixture.componentRef.setInput('intentoId', 'intento-2');
    fixture.detectChanges();
    expect(component.activeTab()).toBe('summary');
  });

  it('reads the integrity panels only when their tab is opened', () => {
    serviceStub.summaryValue = summary;
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance;
    for (const selector of [
      'app-evidence-similarity',
      'app-evidence-provenance',
      'app-evidence-replay',
      'app-evidence-defense-points',
    ]) {
      expect(root.querySelector(selector)).toBeNull();
    }

    component.openTab('similarity');
    fixture.detectChanges();
    expect(
      root.querySelector('#professor-review-panel-similarity app-evidence-similarity'),
    ).not.toBeNull();
    expect(root.querySelector('app-evidence-provenance')).toBeNull();

    component.openTab('origin');
    fixture.detectChanges();
    expect(
      root.querySelector('#professor-review-panel-origin app-evidence-provenance'),
    ).not.toBeNull();
    expect(root.querySelector('#professor-review-panel-origin app-evidence-replay')).not.toBeNull();

    component.openTab('defense');
    fixture.detectChanges();
    expect(
      root.querySelector('#professor-review-panel-defense app-evidence-defense-points'),
    ).not.toBeNull();
  });

  it('does not count technical notes or evidence integrity as signals to review', () => {
    serviceStub.summaryValue = {
      ...summary,
      flags: [
        { code: 'CLOCK_SKEW', severity: 'REVIEW', evidenceEventIds: ['skew-1'], detail: {} },
        { code: 'CLOCK_SKEW', severity: 'REVIEW', evidenceEventIds: ['skew-2'], detail: {} },
        { code: 'EGRESS_BLOCKED', severity: 'REVIEW', evidenceEventIds: ['egress'], detail: {} },
        { code: 'CHAIN_BREAK', severity: 'REVIEW', evidenceEventIds: ['break'], detail: {} },
      ],
    };
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.signals().count).toBe(0);
    expect(component.signalTarget()?.kind).not.toBe('flag');
  });

  it('leads the signal figure to its event in the trail and back, reading no content', () => {
    const eventId = '11111111-1111-4111-8111-111111111111';
    serviceStub.summaryValue = {
      ...summary,
      flags: [
        { code: 'CLOCK_SKEW', severity: 'REVIEW', evidenceEventIds: ['skew-event'], detail: {} },
        { code: 'SUDDEN_COMPLETION', severity: 'REVIEW', evidenceEventIds: [eventId], detail: {} },
      ],
    };
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.signalTarget()?.value).toBe('1 señal para revisar');
    expect(component.signalTarget()?.action).toBe('Ir al evento en la secuencia');

    component.onSignalStat();
    expect(component.highlightEventId()).toBe(eventId);
    expect(component.signalPressed()).toBe(true);
    expect(component.activeTab()).toBe('summary');
    component.onSignalStat();
    expect(component.highlightEventId()).toBeNull();
    expect(serviceStub.selectDetailEvent).not.toHaveBeenCalled();
  });

  it('points the signal figure at an unexplained interval when no signal was raised', () => {
    serviceStub.summaryValue = {
      ...summary,
      gaps: [
        {
          kind: 'HEARTBEAT_GAP',
          from: 0,
          to: 0,
          fromAt: '2026-01-01T00:10:00Z',
          toAt: '2026-01-01T00:15:00Z',
          status: 'UNEXPLAINED',
        },
      ],
    };
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.signalTarget()?.value).toBe('Un intervalo sin evidencia');
    component.onSignalStat();
    expect(component.signalPressed()).toBe(true);
    component.onRowSelected();
    expect(component.signalPressed()).toBe(false);
  });

  it('stores "Agregar marca" as an open observation citing the fact, without leaving the trail', () => {
    serviceStub.summaryValue = summary;
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const marks = fixture.debugElement.query(By.directive(EvidenceReviewMarksComponent))
      .componentInstance as EvidenceReviewMarksComponent;
    const reload = vi.spyOn(marks, 'reload').mockImplementation(() => undefined);
    const create = vi
      .spyOn(TestBed.inject(ReviewMarksService), 'create')
      .mockReturnValue(of({} as ReviewMark));
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');
    const fact = {
      eventId: 'evt-1',
      type: 'FILE_CHANGED',
      serverTs: '2026-01-01T00:21:08Z',
      preview: { subject: 'ProductoService.java' },
    } as TimelineItem;

    component.onMarkRequested(fact);
    fixture.detectChanges();
    expect(component.markContext()).toContain('ProductoService.java · ');
    expect(document.body.textContent).toContain('Agregar marca de revisión');

    component.saveQuickMark('Pegó la respuesta del tutor sin adaptarla.');

    expect(create).toHaveBeenCalledWith(
      'intento-1',
      {
        motive: 'OTHER',
        severity: 'OBSERVATION',
        rationale: 'Pegó la respuesta del tutor sin adaptarla.',
        evidenceEventIds: ['evt-1'],
        confirm: false,
      },
      true,
    );
    expect(component.markFact()).toBeNull();
    expect(reload).toHaveBeenCalled();
    expect(success).toHaveBeenCalledWith('Marca guardada', 'La encontrás en Mis marcas.');
    expect(component.activeTab()).toBe('summary');
  });

  it('keeps the observation open with its failure when the mark cannot be stored', () => {
    serviceStub.summaryValue = summary;
    fixture.detectChanges();
    const component = fixture.componentInstance;
    vi.spyOn(TestBed.inject(ReviewMarksService), 'create').mockReturnValue(
      throwError(() => new Error('offline')),
    );
    const fact = { eventId: 'evt-1', type: 'FILE_CHANGED' } as TimelineItem;

    component.onMarkRequested(fact);
    component.saveQuickMark('Pegó la respuesta del tutor sin adaptarla.');

    expect(component.markFact()).toBe(fact);
    expect(component.markFailed()).toBe(true);
    expect(component.markSaving()).toBe(false);
    component.closeQuickMark();
    expect(component.markFact()).toBeNull();
  });

  it('gives the observation back when the same fact is marked again, and drops it once saved', () => {
    serviceStub.summaryValue = summary;
    fixture.detectChanges();
    const component = fixture.componentInstance;
    vi.spyOn(TestBed.inject(ReviewMarksService), 'create').mockReturnValue(of({} as ReviewMark));
    const fact = { eventId: 'evt-1', type: 'FILE_CHANGED' } as TimelineItem;
    const other = { eventId: 'evt-2', type: 'FILE_CHANGED' } as TimelineItem;

    component.onMarkRequested(fact);
    component.closeQuickMark('Pegó la respuesta del tutor sin adaptarla.');
    component.onMarkRequested(other);
    expect(component.markDraft()).toBe('');
    component.closeQuickMark('');
    component.onMarkRequested(fact);
    expect(component.markDraft()).toBe('Pegó la respuesta del tutor sin adaptarla.');

    component.saveQuickMark('Pegó la respuesta del tutor sin adaptarla.');
    component.onMarkRequested(fact);
    expect(component.markDraft()).toBe('');
  });

  it('counts the marks on the "Mis marcas" tab', () => {
    serviceStub.summaryValue = summary;
    fixture.detectChanges();
    fixture.componentInstance.markCount.set(2);
    expect(fixture.componentInstance.tabs().find(tab => tab.id === 'marks')?.count).toBe(2);
  });

  describe('breadcrumb hierarchy', () => {
    it('binds breadcrumbs when standalone with cohortId', () => {
      let bound: (() => ParentCrumb) | undefined;
      vi.spyOn(BreadcrumbService.prototype, 'bindParentCrumb').mockImplementation(factory => {
        bound = factory;
      });

      const fixture = TestBed.createComponent(EvidencePanelPageComponent);
      fixture.componentRef.setInput('intentoId', 'intento-1');
      fixture.componentRef.setInput('embedded', false);
      fixture.componentRef.setInput('cohortId', 'cohort-1');
      fixture.detectChanges();

      expect(bound).toBeDefined();
    });
  });
});
