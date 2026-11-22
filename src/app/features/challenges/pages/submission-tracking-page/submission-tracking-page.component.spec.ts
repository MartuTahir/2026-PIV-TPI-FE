import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { Observable, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError, ErrorTypeSlug } from '../../../../core/models/problem-details.model';
import { ChallengeVariant } from '../../practical-challenges/data-access/challenge-variants.models';
import { PermissionsService } from '../../../../core/services/permissions.service';
import {
  BreadcrumbService,
  ParentCrumb,
} from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { ToastService } from '../../../../core/services/toast.service';
import { TrackingSnapshot } from '../../data-access/submission-tracking.models';
import { SubmissionTrackingService } from '../../data-access/submission-tracking.service';
import { CourseIntegrityRow } from '../../practical-challenges/evidence/data-access/evidence-integrity';
import { IntegrityBoardService } from '../../practical-challenges/evidence/data-access/integrity-board.service';
import { SubmissionTrackingPageComponent } from './submission-tracking-page.component';
import {
  mockOverlayLayout,
  press,
  settle,
} from '../../../../core/a11y/testing/overlay-focus-test-helpers';

/** A Motor refusal as the auth interceptor hands it over: an `ApiError`, not an `HttpErrorResponse`. */
function problem(status: number, slug: ErrorTypeSlug): ApiError {
  return new ApiError(
    {
      type: 'https://tpi.utn.frc/errors/' + slug,
      title: slug,
      status,
      detail: 'Refused.',
      instance: '/api/engine-challenge',
      requestId: 'request-1',
    },
    slug,
  );
}

const data: TrackingSnapshot = {
  context: { challengeId: 'challenge-1', cohortId: 'cohort-1' },
  challenge: {
    id: 'challenge-1',
    title: 'Test challenge',
    currentVersion: 2,
    type: 'PRACTICAL',
  },
  cohort: {
    id: 'cohort-1',
    courseBaseId: 'base-1',
    courseBaseName: 'Course',
    status: 'ACTIVE',
    startDate: '2026-01-01',
    endDate: '2026-12-01',
    professorRole: 'PROFESSOR',
  },
  enrollments: [
    {
      id: 'e1',
      studentId: 's1',
      studentNumber: '001',
      courseCohortId: 'cohort-1',
      status: 'VALIDATED',
      active: true,
      enrollmentType: 'NORMAL',
      createdAt: '2026-01-01',
    },
  ],
  roster: [
    {
      studentNumber: '001',
      firstName: 'Test',
      lastName: 'Student',
      institutionalEmail: '',
      status: 'ENROLLED',
    },
  ],
  attempts: [
    {
      attemptId: 'a1',
      challengeId: 'challenge-1',
      courseId: 'cohort-1',
      studentId: 's1',
      attemptNumber: 1,
      status: 'STARTED',
      score: null,
      effectiveScore: null,
      verdict: null,
      closureReason: null,
      late: false,
      startedAt: '2026-10-03T10:00:00',
      submittedAt: null,
      completedAt: null,
    },
  ],
  rosterUnavailable: false,
  names: new Map(),
};

describe('SubmissionTrackingPageComponent', () => {
  let hasEvidenceCapability = false;
  const response = signal<TrackingSnapshot | undefined>(data);
  const loading = signal(false);
  const error = signal<unknown>(undefined);
  const reload = vi.fn();
  const boardRead = new Subject<ReadonlyMap<string, CourseIntegrityRow>>();
  const signalsOf = (
    attemptId: string,
    priorityCount: number,
    similarity: number | null,
  ): CourseIntegrityRow => ({
    attemptId,
    studentId: 's1',
    submitted: true,
    reviewSignalCount: priorityCount,
    integritySignalCount: 0,
    priorityCount,
    maxSimilarity: similarity,
    similarityStatus: 'DONE',
    origin: 'ENVIRONMENT',
  });
  const annul = vi.fn();
  const refreshAttempts = vi.fn((snapshot: TrackingSnapshot): Observable<TrackingSnapshot> =>
    of(snapshot),
  );
  const success = vi.fn();
  const resource = {
    value: response,
    hasValue: (): boolean => response() !== undefined,
    isLoading: loading,
    error,
    reload,
  };
  beforeEach(() => {
    hasEvidenceCapability = false;
    response.set(data);
    loading.set(false);
    error.set(undefined);
    reload.mockReset();
    annul.mockReset();
    refreshAttempts.mockReset();
    refreshAttempts.mockImplementation(snapshot => of(snapshot));
    success.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ challengeId: 'challenge-1' }),
              queryParamMap: convertToParamMap({ cohortId: 'cohort-1' }),
            },
            paramMap: of(convertToParamMap({ challengeId: 'challenge-1' })),
            queryParamMap: of(convertToParamMap({ cohortId: 'cohort-1' })),
          },
        },
        {
          provide: SubmissionTrackingService,
          useValue: { resource: (): typeof resource => resource, annul, refreshAttempts },
        },
        { provide: IntegrityBoardService, useValue: { board: () => boardRead } },
        { provide: ToastService, useValue: { success } },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean =>
              capability === 'viewAttemptEvidence' && hasEvidenceCapability,
          },
        },
      ],
    });
  });
  function render(): ComponentFixture<SubmissionTrackingPageComponent> {
    const fixture = TestBed.createComponent(SubmissionTrackingPageComponent);
    fixture.detectChanges();
    return fixture;
  }
  describe('background refresh', () => {
    it('reads only the attempts again and shows a delivery that just arrived', () => {
      vi.useFakeTimers();
      refreshAttempts.mockImplementation(snapshot =>
        of({
          ...snapshot,
          attempts: [{ ...snapshot.attempts[0], status: 'SUBMITTED', submittedAt: '2026-10-03' }],
        }),
      );
      const page = render().componentInstance;

      vi.advanceTimersByTime(10_000);

      expect(reload).not.toHaveBeenCalled();
      expect(page.rows()[0].attempt?.status).toBe('SUBMITTED');
      vi.useRealTimers();
    });

    it('keeps the table on screen when the background read fails', () => {
      vi.useFakeTimers();
      refreshAttempts.mockImplementation(() => throwError(() => new Error('offline')));
      const fixture = render();

      vi.advanceTimersByTime(10_000);
      fixture.detectChanges();

      expect(refreshAttempts).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.rows()[0].attempt?.status).toBe('STARTED');
      expect((fixture.nativeElement as HTMLElement).querySelector('generic-callout')).toBeNull();
      vi.useRealTimers();
    });
  });

  it('renders the real context, student identity and pending score without mock placeholders', () => {
    const fixture = render();
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('Test challenge');
    expect(text).toContain('Test Student');
    expect(text).toContain('001');
    expect(fixture.componentInstance.scoreLabel(fixture.componentInstance.rows()[0])).toBe('—');
  });
  it('keeps a real zero score and does not invent a /100 scale', () => {
    response.set({ ...data, attempts: [{ ...data.attempts[0], score: 0 }] });
    const page = render().componentInstance;
    expect(page.scoreLabel(page.rows()[0])).toBe('0');
  });
  it('shows the effective score and keeps the original when the retry penalty applied', () => {
    response.set({
      ...data,
      attempts: [{ ...data.attempts[0], score: 8, effectiveScore: 6.4 }],
    });
    const page = render().componentInstance;

    expect(page.scoreLabel(page.rows()[0])).toBe('6,4');
    expect(page.rawScoreLabel(page.rows()[0])).toContain('8');
  });
  it('shows the variant column and numbers each variant by its position in the pool', () => {
    const pool = (id: string): ChallengeVariant => ({
      id,
      challengeId: 'challenge-1',
      provisioningStatus: 'READY',
      creationDatetime: '2026-10-01T10:00:00Z',
    });
    response.set({
      ...data,
      attempts: [
        { ...data.attempts[0], attemptId: 'a1', variantId: 'variant-2' },
        { ...data.attempts[0], attemptId: 'a2', studentId: 's2', variantId: 'challenge-1' },
      ],
      variantPool: [pool('challenge-1'), pool('variant-1'), pool('variant-2')],
    });
    const page = render().componentInstance;

    expect(page.columns().map(column => column.key)).toContain('variant');
    expect(page.variantText(page.rows()[0])).toBe('Variante 2');
    expect(page.variantText(page.rows()[1])).toBe('Base');
  });
  it('keeps the variant column out of a table without variant attempts', () => {
    response.set({ ...data, attempts: [{ ...data.attempts[0], variantId: 'challenge-1' }] });
    const page = render().componentInstance;

    expect(page.columns().map(column => column.key)).not.toContain('variant');
  });
  it('names a variant by its short id when the pool cannot be read', () => {
    response.set({
      ...data,
      attempts: [{ ...data.attempts[0], variantId: 'b7f3c2d9-4e5a' }],
      variantPool: null,
    });
    const page = render().componentInstance;

    expect(page.columns().map(column => column.key)).toContain('variant');
    expect(page.variantText(page.rows()[0])).toBe('Variante b7f3c2d9');
  });
  it('requires a non-blank reason and never makes an optimistic local cancellation', () => {
    const page = render().componentInstance;
    const pending = new Subject<unknown>();
    annul.mockReturnValue(pending);
    page.openAnnulment(page.rows()[0]);
    page.reason.set('   ');
    page.submitAnnulment(new Event('submit'));
    expect(annul).not.toHaveBeenCalled();
    page.reason.set('Real reason');
    page.submitAnnulment(new Event('submit'));
    page.submitAnnulment(new Event('submit'));
    expect(annul).toHaveBeenCalledTimes(1);
    expect(page.rows()[0].attempt?.status).toBe('STARTED');
    expect(reload).not.toHaveBeenCalled();
    pending.next({ status: 'FAILED', closureReason: 'CANCELLED' });
    pending.complete();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(success).toHaveBeenCalledTimes(1);
    expect(page.selected()).toBeNull();
    expect(page.submitting()).toBe(false);
  });
  it('focuses the required reason when annulment is invalid', async () => {
    const fixture = render();
    const page = fixture.componentInstance;
    page.openAnnulment(page.rows()[0]);
    await fixture.whenStable();
    page.submitAnnulment(new Event('submit'));
    await fixture.whenStable();

    expect(document.activeElement).toBe(
      (fixture.nativeElement as HTMLElement).querySelector('.annul-form textarea'),
    );
    expect(annul).not.toHaveBeenCalled();
  });

  it.each(['THEORETICAL', 'PRACTICAL'] as const)(
    'preserves the reason after an unclassified conflict in a %s challenge',
    type => {
      response.set({ ...data, challenge: { ...data.challenge, type } });
      const page = render().componentInstance;
      const pending = new Subject<unknown>();
      annul.mockReturnValue(pending);
      page.openAnnulment(page.rows()[0]);
      page.reason.set('Keep this reason');
      page.submitAnnulment(new Event('submit'));
      pending.error(new HttpErrorResponse({ status: 409 }));
      expect(page.reason()).toBe('Keep this reason');
      expect(page.mutationError()).toContain('por su estado actual');
      expect(page.mutationError()).not.toContain('ya está cerrado');
      expect(success).not.toHaveBeenCalled();
      expect(page.submitting()).toBe(false);
    },
  );
  it.each(['THEORETICAL', 'PRACTICAL'] as const)(
    'handles the Motor problem response in a %s challenge without inferring closure',
    type => {
      response.set({ ...data, challenge: { ...data.challenge, type } });
      const page = render().componentInstance;
      const pending = new Subject<unknown>();
      annul.mockReturnValue(pending);
      page.openAnnulment(page.rows()[0]);
      page.reason.set('Keep this reason');
      page.submitAnnulment(new Event('submit'));
      pending.error(problem(409, 'attempt-already-closed'));
      expect(page.mutationError()).toContain('por su estado actual');
      expect(page.reason()).toBe('Keep this reason');
    },
  );
  it('does not offer cancellation to a read-only cohort professor', () => {
    response.set({ ...data, cohort: { ...data.cohort, professorRole: 'PROFESSOR_READ_ONLY' } });
    const page = render().componentInstance;
    page.openAnnulment(page.rows()[0]);
    expect(page.selected()).toBeNull();
    expect(page.canAnnul(page.rows()[0])).toBe(false);
  });
  it('shows the evidence hand-off to a read-only professor with the capability, without annulment', () => {
    hasEvidenceCapability = true;
    response.set({ ...data, cohort: { ...data.cohort, professorRole: 'PROFESSOR_READ_ONLY' } });
    const fixture = render();
    const page = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;

    expect(page.columns().map(column => column.key)).toContain('action');
    expect(element.querySelector('app-evidence-entry-link generic-button')).not.toBeNull();
    expect(page.annullable(page.rows()[0])).toBe(false);
    expect(
      Array.from(element.querySelectorAll('generic-table generic-button')).some(button =>
        button.textContent?.includes('Anular'),
      ),
    ).toBe(false);
  });
  it('does not render the evidence hand-off without the capability', () => {
    const element = render().nativeElement as HTMLElement;

    expect(element.querySelector('app-evidence-entry-link generic-button')).toBeNull();
  });
  it('does not render the evidence hand-off for theoretical challenges', () => {
    hasEvidenceCapability = true;
    response.set({
      ...data,
      challenge: { ...data.challenge, type: 'THEORETICAL' },
    });
    const element = render().nativeElement as HTMLElement;

    expect(element.querySelector('app-evidence-entry-link')).toBeNull();
  });
  it('offers no action column for a theoretical challenge a read-only professor may review', () => {
    hasEvidenceCapability = true;
    response.set({
      ...data,
      challenge: { ...data.challenge, type: 'THEORETICAL' },
      cohort: { ...data.cohort, professorRole: 'PROFESSOR_READ_ONLY' },
    });
    const fixture = render();
    const page = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;

    expect(page.showsEvidence()).toBe(false);
    expect(page.columns().map(column => column.key)).not.toContain('action');
    expect(element.querySelector('app-evidence-entry-link')).toBeNull();
  });
  it('names the student in the per-row evidence control for a practical challenge', () => {
    hasEvidenceCapability = true;
    const fixture = render();
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'app-evidence-entry-link button',
    );

    expect(button).not.toBeNull();
    expect(button?.textContent?.trim()).toBe('Ver entrega');
    expect(button?.getAttribute('aria-label')).toBe('Ver entrega de Test Student');
  });
  it('navigates from a practical attempt row to the teacher review of its delivery', () => {
    hasEvidenceCapability = true;
    const fixture = render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const link = (fixture.nativeElement as HTMLElement).querySelector(
      'app-evidence-entry-link generic-button',
    );

    expect(link).not.toBeNull();
    link?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'a1', 'review'], {
      queryParams: { challengeId: 'challenge-1', cohortId: 'cohort-1' },
    });
  });
  it('puts the signals and the similarity of each attempt next to it, once they are read', () => {
    hasEvidenceCapability = true;
    const fixture = render();
    const page = fixture.componentInstance;
    const row = page.rows()[0];

    expect(page.columns().map(column => column.key)).toEqual(
      expect.arrayContaining(['signals', 'similarity']),
    );
    expect(page.boardState()).toBe('loading');
    expect(page.signalsLabel(row)).toBe('…');

    boardRead.next(new Map([['a1', signalsOf('a1', 2, 0.826)]]));
    fixture.detectChanges();
    expect(page.boardState()).toBe('ready');
    expect(page.signalsLabel(row)).toBe('2');
    expect(page.similarityLabel(row)).toBe('83 %');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('no cambian la nota');
  });

  it('shows a dash when an attempt has no similarity and says when the signals could not be read', () => {
    hasEvidenceCapability = true;
    const fixture = render();
    const page = fixture.componentInstance;

    boardRead.next(new Map([['a1', signalsOf('a1', 0, null)]]));
    expect(page.signalsLabel(page.rows()[0])).toBe('0');
    expect(page.similarityLabel(page.rows()[0])).toBe('—');

    boardRead.error(new Error('boom'));
    expect(page.boardState()).toBe('failed');
  });

  it('keeps the signals out of the table for who may not read the evidence', () => {
    const page = render().componentInstance;

    expect(page.columns().map(column => column.key)).not.toContain('signals');
    expect(page.boardState()).toBe('idle');
  });

  it('does not enable annulment when Courses omits the professor role', () => {
    response.set({ ...data, cohort: { ...data.cohort, professorRole: undefined } });
    const page = render().componentInstance;
    expect(page.canAnnul(page.rows()[0])).toBe(false);
  });
  it('hides stale rows while a new request is loading', () => {
    loading.set(true);
    const fixture = render();
    expect(fixture.componentInstance.rows()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-table')).toBeNull();
  });
  it('gives pending correction its own card and names the student in the annul action', () => {
    response.set({ ...data, attempts: [{ ...data.attempts[0], status: 'SUBMITTED' }] });
    const fixture = render();
    const element = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.summary().pending).toBe(1);
    expect(element.querySelectorAll('generic-stat')).toHaveLength(5);
    expect(fixture.componentInstance.annulLabel(fixture.componentInstance.rows()[0])).toBe(
      'Anular intento de Test Student',
    );
  });
  it('shows no annul button for a closed attempt and no raw identifiers as text', () => {
    response.set({
      ...data,
      roster: [],
      attempts: [{ ...data.attempts[0], status: 'COMPLETED', verdict: 'PASSED' }],
    });
    const fixture = render();
    const element = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.annullable(fixture.componentInstance.rows()[0])).toBe(false);
    expect(element.querySelector('generic-table generic-button')).toBeNull();
    expect(element.textContent).not.toContain('cohort-1');
    expect(element.textContent).not.toContain('s1');
    expect(element.querySelector('.student-name')?.getAttribute('title')).toBe('s1');
  });
  it('drops the action column for a read-only professor', () => {
    response.set({ ...data, cohort: { ...data.cohort, professorRole: 'PROFESSOR_READ_ONLY' } });
    const page = render().componentInstance;
    expect(page.columns().map(column => column.key)).not.toContain('action');
  });
  it('separates an annulled attempt from a failed grade', () => {
    response.set({
      ...data,
      attempts: [
        { ...data.attempts[0], status: 'FAILED', closureReason: 'CANCELLED' },
        { ...data.attempts[0], attemptId: 'a2', status: 'COMPLETED', verdict: 'FAILED' },
      ],
    });
    const page = render().componentInstance;
    const [cancelled, notPassed] = page.rows();
    expect(page.stateAppearance(cancelled)).toBe('outline');
    expect(page.stateAppearance(notPassed)).toBe('soft');
  });
  it('keeps the attempts with a warning when only the roster failed', () => {
    response.set({ ...data, rosterUnavailable: true });
    const fixture = render();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Seguimiento incompleto');
    expect(element.textContent).toContain('No pudimos cargar la lista de alumnos del curso');
    expect(element.querySelector('generic-table')).not.toBeNull();
    expect(fixture.componentInstance.rows().length).toBeGreaterThan(0);
  });
  it('links back to the Entregas tab of the cohort it came from, inside the app', () => {
    const element = render().nativeElement as HTMLElement;
    const back = element.querySelector<HTMLAnchorElement>('.breadcrumb a');

    expect(back?.getAttribute('href')).toBe('/courses/cohort-1/submissions');
  });
  it('renders explicit failure instead of an empty successful table', () => {
    error.set(new HttpErrorResponse({ status: 403 }));
    response.set(undefined);
    const fixture = render();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('No tenés permiso');
    expect(element.querySelector('generic-table')).toBeNull();
  });
  it('explains the forbidden cohort Motor sends as a problem response', () => {
    error.set(problem(403, 'course-not-assigned'));
    response.set(undefined);
    const element = render().nativeElement as HTMLElement;
    expect(element.textContent).toContain('No tenés permiso');
  });
  it('titles a load failure after the tracking, not a vague operation', () => {
    error.set(new HttpErrorResponse({ status: 500 }));
    response.set(undefined);
    const element = render().nativeElement as HTMLElement;
    expect(element.textContent).toContain('No pudimos cargar el seguimiento de entregas');
    expect(element.textContent).not.toContain('No se pudo completar la operación');
  });
  it('shows the screen text for a generic failure, never the backend detail', () => {
    error.set(problem(500, 'internal-error' as ErrorTypeSlug));
    response.set(undefined);
    const element = render().nativeElement as HTMLElement;
    expect(element.textContent).toContain('No pudimos cargar los datos del seguimiento');
    expect(element.textContent).not.toContain('Refused.');
  });
  it('keeps the screen 403 text over the generic access-denied type', () => {
    error.set(problem(403, 'access-denied'));
    response.set(undefined);
    const element = render().nativeElement as HTMLElement;
    expect(element.textContent).toContain(
      'No tenés permiso para completar esta acción en el seguimiento',
    );
  });
  it('shows the agreed text of a known error type', () => {
    const unavailable = problem(503, 'service-unavailable');
    error.set(new Error('Resource failed', { cause: unavailable }));
    response.set(undefined);
    const element = render().nativeElement as HTMLElement;
    expect(element.textContent).toContain(unavailable.message);
    expect(element.textContent).not.toContain('No pudimos cargar los datos del seguimiento');
  });
  it('prefers the dictionary text of a specific backend code', () => {
    error.set(
      new ApiError(
        {
          type: 'https://tpi.utn.frc/errors/access-denied',
          title: 'Forbidden',
          status: 403,
          detail: 'Refused.',
          instance: '/api/engine-challenge',
          requestId: 'request-1',
          code: 'NOTIFICATIONS_TRIGGER_NOT_FOUND',
        },
        'access-denied',
      ),
    );
    response.set(undefined);
    const element = render().nativeElement as HTMLElement;
    expect(element.textContent).toContain('No encontramos ese disparador de notificaciones');
    expect(element.textContent).not.toContain('No tenés permiso');
    expect(element.textContent).not.toContain('Refused.');
  });

  // Keyboard-only pass over the real annulment modal, per the accessibility
  // skill's DoD: open, focus inside, Tab/Shift+Tab cycles, Esc closes and
  // returns focus to the trigger. This page swapped a hand-rolled
  // `cdkTrapFocus` wrapper for `OverlayFocusDirective`; nothing here
  // previously verified that the swap kept focus management working.
  describe('keyboard navigation (real overlay)', () => {
    let fixture: ComponentFixture<SubmissionTrackingPageComponent>;
    let root: HTMLElement;

    beforeEach(() => {
      mockOverlayLayout();
      fixture = render();
      root = fixture.nativeElement as HTMLElement;
      document.body.appendChild(root);
    });

    afterEach(() => {
      vi.restoreAllMocks();
      root.remove();
    });

    it('opens the annulment modal with Enter, traps Tab, and Esc returns focus to the trigger', async () => {
      const trigger = root.querySelector<HTMLButtonElement>(
        'button[aria-label="Anular intento de Test Student"]',
      )!;
      trigger.focus();
      trigger.click(); // Enter/Space on a focused native <button> activates it the same way.
      await settle(fixture);

      const panel = root.querySelector('generic-modal [role="dialog"]');
      expect(panel).not.toBeNull();
      expect(panel?.contains(document.activeElement)).toBe(true);

      const anchors = Array.from(document.querySelectorAll<HTMLElement>('.cdk-focus-trap-anchor'));
      expect(anchors.length).toBeGreaterThan(0);
      anchors[anchors.length - 1].dispatchEvent(new FocusEvent('focus'));
      expect(panel?.contains(document.activeElement)).toBe(true);

      press('Escape');
      await settle(fixture);

      expect(root.querySelector('generic-modal [role="dialog"]')).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });

    it('asks the action as a question, states it is irreversible and starts on the safe cancel', async () => {
      const page = fixture.componentInstance;
      page.openAnnulment(page.rows()[0]);
      await settle(fixture);

      const panel = root.querySelector<HTMLElement>('generic-modal [role="dialog"]')!;
      expect(panel.classList).toContain('size-md');
      expect(panel.getAttribute('aria-label')).toBe('¿Anular el intento de Test Student?');
      expect(panel.textContent).toContain('no se puede deshacer');

      const actions = Array.from(panel.querySelectorAll<HTMLButtonElement>('.actions button'));
      expect(actions.map(button => button.textContent?.trim())).toEqual([
        'Cancelar',
        'Anular intento',
      ]);
      expect(document.activeElement).toBe(actions[0]);
    });

    it('blocks cancel, close and Esc while the annulment is being sent', async () => {
      const page = fixture.componentInstance;
      const pending = new Subject<unknown>();
      annul.mockReturnValue(pending);
      page.openAnnulment(page.rows()[0]);
      page.reason.set('Duplicate attempt');
      await settle(fixture);

      page.submitAnnulment(new Event('submit'));
      await settle(fixture);

      const panel = root.querySelector<HTMLElement>('generic-modal [role="dialog"]')!;
      const actions = Array.from(panel.querySelectorAll<HTMLButtonElement>('.actions button'));
      expect(actions.every(button => button.disabled)).toBe(true);
      expect(actions[1].textContent).toContain('Anulando…');
      expect(panel.querySelector('button[aria-label="Cerrar"]')).toBeNull();

      press('Escape');
      await settle(fixture);
      expect(root.querySelector('generic-modal [role="dialog"]')).not.toBeNull();
      expect(page.selected()).not.toBeNull();

      pending.next({});
      pending.complete();
      await settle(fixture);
      expect(root.querySelector('generic-modal [role="dialog"]')).toBeNull();
    });
  });

  describe('breadcrumb hierarchy', () => {
    it('binds course hierarchy with grades crumb when cohortId is present in query', () => {
      let bound: (() => ParentCrumb) | undefined;
      vi.spyOn(BreadcrumbService.prototype, 'bindParentCrumb').mockImplementation(factory => {
        bound = factory;
      });

      render();
      expect(bound).toBeDefined();
      const crumbs = bound?.();
      expect(crumbs).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Course', path: '/courses/cohort-1/general' },
        { label: 'Entregas', path: '/courses/cohort-1/submissions' },
      ]);
      expect(JSON.stringify(crumbs)).not.toContain('/challenges');
    });
  });
});
