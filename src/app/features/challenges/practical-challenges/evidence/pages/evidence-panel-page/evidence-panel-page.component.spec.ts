import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidencePanelService } from '../../evidence-panel.service';
import { EvidenceTimelineSnapshot } from '../../data-access/evidence-timeline-snapshot';
import { EvidenceAttemptInfoService } from '../../data-access/evidence-attempt-info.service';
import { EvidenceTimelineSnapshotStub } from '../../data-access/evidence-timeline-snapshot.testing';
import { EVIDENCE_TELEMETRY_CONFIG } from '../../data-access/evidence-telemetry-query';
import { EvidencePanelPageComponent } from './evidence-panel-page.component';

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

  let fixture: ComponentFixture<EvidencePanelPageComponent>;
  let snapshot: EvidenceTimelineSnapshotStub;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const hostElement = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    vi.clearAllMocks();
    serviceStub.summaryValue = undefined;
    serviceStub.summaryError = undefined;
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
    expect(nativeText()).toContain('Evidencia de la sesión');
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
    expect(nativeText()).not.toContain('Evidencia de la sesión');
    // The panel itself still loads for the attempt it was given.
    expect(snapshot.select).toHaveBeenCalledWith('intento-1');
  });

  it('reaches ready and loads the timeline from the summary alone', () => {
    serviceStub.summaryValue = summary;

    fixture.detectChanges();

    // Regression for the deadlock: the state is ready and a page was requested
    // without any timeline item existing beforehand.
    expect(snapshot.select).toHaveBeenCalledWith('intento-1');
    expect(serviceStub.setTimelineQuery).not.toHaveBeenCalled();
    expect(nativeText()).toContain('Evidencia de la sesión');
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
    expect(component.activeTab()).toBe('marks');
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
    expect(root.querySelectorAll('[role="tab"]').length).toBe(3);
    expect(root.querySelectorAll('[role="tabpanel"]:not([hidden])').length).toBe(1);
    const summaryPanel = root.querySelector('#professor-review-panel-summary');
    expect(summaryPanel?.querySelector('app-evidence-challenge-info')).toBeNull();
    expect(summaryPanel?.querySelector('generic-disclosure')).toBeNull();
    expect(summaryPanel?.querySelector('app-evidence-telemetry')).not.toBeNull();
    expect(
      Array.from(root.querySelectorAll('.summary-facts dd')).map(node => node.textContent?.trim()),
    ).toEqual(['1', '3', '0', '0']);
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
});
