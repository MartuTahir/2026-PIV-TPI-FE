import { HttpErrorResponse } from '@angular/common/http';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import {
  ActiveCalibration,
  CalibrationRun,
  ChallengeOverlay,
  GoldenSetVersion,
  GoverningCalibration,
  Page,
  POLL_FAST_MS,
  POLL_SLOW_MS,
} from '../../data-access/calibration.models';
import {
  ChallengeCalibrationService,
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';
import { ChallengeCalibrationPanelComponent } from './challenge-calibration-panel.component';

interface FakeResource<T> {
  value: WritableSignal<T | undefined>;
  isLoading: WritableSignal<boolean>;
  error: WritableSignal<unknown>;
  hasValue: () => boolean;
  reload: ReturnType<typeof vi.fn>;
}

function fakeResource<T>(value: T | undefined, error?: unknown): FakeResource<T> {
  const current = signal<T | undefined>(value);
  return {
    value: current,
    isLoading: signal(false),
    error: signal<unknown>(error),
    hasValue: () => current() !== undefined,
    reload: vi.fn(),
  };
}

const COURSE = 'c0000000-0000-4000-8000-000000000001';
const CHALLENGE = 'd0000000-0000-4000-8000-000000000001';
const ACTIVE_RUN = 'a0000000-0000-4000-8000-000000000001';

const overlay = (extra: Partial<ChallengeOverlay> = {}): ChallengeOverlay => ({
  id: 'o1',
  courseId: COURSE,
  challengeId: CHALLENGE,
  baselineId: 'b1',
  state: 'REVIEW_REQUIRED',
  revision: 1,
  ...extra,
});

const run = (
  state: CalibrationRun['state'],
  extra: Partial<CalibrationRun> = {},
): CalibrationRun => ({
  id: 'r1',
  course_id: COURSE,
  state,
  progress: state === 'RUNNING' ? 40 : 100,
  ...extra,
});

const conflict = (code: string): HttpErrorResponse =>
  new HttpErrorResponse({ status: 409, error: { code, detail: 'texto del servidor' } });

describe('ChallengeCalibrationPanelComponent', () => {
  let fixture: ComponentFixture<ChallengeCalibrationPanelComponent>;
  let panel: ChallengeCalibrationPanelComponent;
  let governing: FakeResource<GoverningCalibration>;
  let active: FakeResource<ActiveCalibration>;
  let goldenSets: FakeResource<Page<GoldenSetVersion>>;
  /** The checks of the followed run, and the run id the panel asked for. */
  let checked: FakeResource<CalibrationRun>;
  let checkedIds: () => { courseId: string; runId: string } | undefined;
  let draft: FakeResource<ChallengeOverlay>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let activeOptions: unknown;

  /** @returns the run id the panel is checking, if any */
  const checkedRunId = (): string | undefined => checkedIds()?.runId;
  /** Answers the current check like httpResource: loading, then the run. */
  function answerCheck(next: CalibrationRun): void {
    checked.isLoading.set(true);
    TestBed.tick();
    checked.value.set(next);
    checked.isLoading.set(false);
    TestBed.tick();
  }

  function render(
    source: GoverningCalibration | undefined,
    activeCalibration: ActiveCalibration | undefined = {
      course_id: COURSE,
      calibration_run_id: ACTIVE_RUN,
      activated_at: '2026-10-17T12:00:00Z',
    },
    activeError?: unknown,
  ): HTMLElement {
    governing = fakeResource(source);
    checked = fakeResource<CalibrationRun>(undefined);
    draft = fakeResource<ChallengeOverlay>(overlay({ revision: 3 }));
    active = fakeResource(activeCalibration, activeError);
    goldenSets = fakeResource<Page<GoldenSetVersion>>({
      items: [
        { id: 'g1', family_id: 'f1', name: 'Banco', version: 2, state: 'PUBLISHED' },
        { id: 'g2', family_id: 'f2', name: 'Borrador', version: 1, state: 'DRAFT' },
      ],
    });
    api = {
      governingResource: vi.fn(() => governing),
      createDraft: vi.fn(() => of(overlay())),
      useGoldenSet: vi.fn(() => of(overlay({ goldenSetVersionId: 'g1' }))),
      start: vi.fn(() => of(run('QUEUED', { progress: 0 }))),
      runResource: vi.fn((ids: () => { courseId: string; runId: string } | undefined) => {
        checkedIds = ids;
        return checked;
      }),
      activate: vi.fn(() => of({ source: 'CHALLENGE', calibration_run_id: 'r1' })),
      inherit: vi.fn(() => of({ source: 'COURSE', calibration_run_id: ACTIVE_RUN })),
      draftResource: vi.fn(() => draft),
      rebase: vi.fn(() => of(overlay({ revision: 4 }))),
    };
    TestBed.configureTestingModule({
      imports: [ChallengeCalibrationPanelComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: ChallengeCalibrationService, useValue: api },
        {
          provide: CourseCalibrationRunsService,
          useValue: {
            activeResource: (
              _courseId: unknown,
              options?: unknown,
            ): FakeResource<ActiveCalibration> => {
              activeOptions = options;
              return active;
            },
          },
        },
        {
          provide: CourseGoldenSetsService,
          useValue: { goldenSetsResource: (): FakeResource<Page<GoldenSetVersion>> => goldenSets },
        },
      ],
    });
    fixture = TestBed.createComponent(ChallengeCalibrationPanelComponent);
    panel = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', COURSE);
    fixture.componentRef.setInput('challengeId', CHALLENGE);
    fixture.componentRef.setInput('canWrite', true);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ') ?? '';

  afterEach(() => vi.useRealTimers());

  it('readsTheActiveCalibrationAndTheRunChecksWithoutTheGlobalToast', () => {
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });

    expect(activeOptions).toBe(QUIET_WIRE);
    expect(api['runResource']).toHaveBeenCalledWith(expect.any(Function), QUIET_WIRE);
  });

  it('anOwnCalibrationShowsAsTheChallengesAndOffersToInheritAgain', () => {
    const host = render({ source: 'CHALLENGE', calibration_run_id: 'r9' });

    expect(text(host)).toContain('courses.calibration.challenge.source.challenge');
    expect(text(host)).toContain('courses.calibration.challenge.inherit');
  });

  it('anInheritedOneShowsTheCourses_andSaysWhenItIsAnEarlierVersion', () => {
    let host = render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    expect(text(host)).toContain('courses.calibration.challenge.source.course');
    expect(text(host)).not.toContain('courses.calibration.challenge.olderVersion');

    TestBed.resetTestingModule();
    host = render({ source: 'COURSE', calibration_run_id: 'older-run' });
    expect(text(host)).toContain('courses.calibration.challenge.olderVersion');
  });

  it('withoutAnActiveCourseCalibrationItExplainsWhyAndLinksToTheCourse', () => {
    const host = render(
      { source: 'NONE' },
      undefined,
      new HttpErrorResponse({ status: 404, error: null }),
    );

    expect(text(host)).toContain('courses.calibration.challenge.none.title');
    const link = host.querySelector<HTMLAnchorElement>('a[genericButton]');
    expect(link?.getAttribute('href')).toBe(`/courses/${COURSE}/ai-consumption/calibration`);
    expect(host.querySelector('.own')).toBeNull();
  });

  it('aFailedStatusReadOffersRetry_notTheNoCalibrationMessage', () => {
    const host = render(
      { source: 'COURSE', calibration_run_id: ACTIVE_RUN },
      undefined,
      new HttpErrorResponse({ status: 503, error: null }),
    );

    expect(text(host)).toContain('courses.calibration.challenge.loadError');
    expect(text(host)).not.toContain('courses.calibration.challenge.none.title');
  });

  it('createsTheDraftChoosesAGoldenSetRunsPollsAndPutsItInUse', () => {
    vi.useFakeTimers();
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });

    panel.useOwn();
    expect(api['createDraft']).toHaveBeenCalledWith(COURSE, CHALLENGE, ACTIVE_RUN);
    expect(panel.step()).toBe('golden-set');
    expect(panel.goldenSetOptions().map(option => option.value)).toEqual(['g1']);

    panel.pickGoldenSet('g1');
    panel.applyGoldenSet();
    expect(api['useGoldenSet']).toHaveBeenCalledWith(COURSE, CHALLENGE, 'g1');
    expect(panel.step()).toBe('ready');

    panel.startRun();
    expect(panel.step()).toBe('running');
    TestBed.tick();
    expect(checkedRunId()).toBeUndefined();
    vi.advanceTimersByTime(POLL_FAST_MS);
    TestBed.tick();
    expect(checkedIds()).toEqual({ courseId: COURSE, runId: 'r1' });
    answerCheck(run('PASSED', { mae_final: 2.5, max_individual_error: 6 }));
    expect(panel.step()).toBe('finished');
    expect(panel.runMeetsPar14()).toBe(true);

    panel.activate();
    expect(api['activate']).toHaveBeenCalledWith(COURSE, CHALLENGE, 'r1');
    expect(governing.reload).toHaveBeenCalled();
    expect(panel.step()).toBe('idle');
    expect(panel.announcement()).toBe('courses.calibration.challenge.announce.activated');
  });

  it('keepsCheckingWhileTheRunGoesOn_andStopsOnceItEnds', () => {
    vi.useFakeTimers();
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    api['start'].mockReturnValue(of(run('RUNNING')));

    panel.startRun();
    TestBed.tick();
    vi.advanceTimersByTime(POLL_FAST_MS);
    TestBed.tick();
    answerCheck(run('RUNNING', { progress: 60 }));
    expect(panel.run()?.progress).toBe(60);
    vi.advanceTimersByTime(POLL_FAST_MS);
    expect(checked.reload).toHaveBeenCalledTimes(1);

    answerCheck(run('FAILED', { failure_code: 'PROVIDER_UNAVAILABLE' }));
    vi.advanceTimersByTime(POLL_SLOW_MS * 3);

    expect(checked.reload).toHaveBeenCalledTimes(1);
    expect(panel.step()).toBe('finished');
    expect(panel.runPassed()).toBe(false);
  });

  it('aFailedCheckIsAskedAgainOnTheNextTick', () => {
    vi.useFakeTimers();
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    api['start'].mockReturnValue(of(run('RUNNING')));
    panel.startRun();
    TestBed.tick();
    vi.advanceTimersByTime(POLL_FAST_MS);
    TestBed.tick();

    checked.isLoading.set(true);
    TestBed.tick();
    checked.error.set(new HttpErrorResponse({ status: 503 }));
    checked.isLoading.set(false);
    TestBed.tick();
    vi.advanceTimersByTime(POLL_FAST_MS);

    expect(panel.step()).toBe('running');
    expect(checked.reload).toHaveBeenCalledTimes(1);
  });

  it('aCheckThatCannotPassStopsPollingUntilTheTeacherAsksAgain', () => {
    vi.useFakeTimers();
    const host = render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    api['start'].mockReturnValue(of(run('RUNNING')));
    panel.startRun();
    TestBed.tick();
    vi.advanceTimersByTime(POLL_FAST_MS);
    TestBed.tick();

    checked.isLoading.set(true);
    TestBed.tick();
    checked.error.set(new HttpErrorResponse({ status: 404 }));
    checked.isLoading.set(false);
    TestBed.tick();
    vi.advanceTimersByTime(POLL_SLOW_MS * 10);
    fixture.detectChanges();

    expect(checked.reload).not.toHaveBeenCalled();
    expect(panel.runCheckLost()).toBe(true);
    expect(host.textContent).toContain('courses.calibration.challenge.own.runCheckLost');
    expect(host.querySelector('.run')?.getAttribute('aria-busy')).toBe('false');

    panel.checkRunAgain();
    expect(checked.reload).toHaveBeenCalledTimes(1);
  });

  it('aCheckThatArrivesAfterInheritingDoesNotBringTheRunBack', () => {
    vi.useFakeTimers();
    render({ source: 'CHALLENGE', calibration_run_id: 'r9' });
    api['start'].mockReturnValue(of(run('RUNNING')));
    panel.startRun();
    TestBed.tick();
    vi.advanceTimersByTime(POLL_FAST_MS);
    TestBed.tick();
    expect(checkedRunId()).toBe('r1');

    panel.askInherit();
    panel.inherit();
    TestBed.tick();
    expect(checkedRunId()).toBeUndefined();
    answerCheck(run('RUNNING', { progress: 80 }));
    vi.advanceTimersByTime(POLL_SLOW_MS * 3);

    expect(panel.run()).toBeNull();
    expect(panel.step()).toBe('idle');
    expect(checked.reload).not.toHaveBeenCalled();
  });

  it('aRunStartWhoseAnswerWasLostIsRetriedWithTheSameKey', () => {
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    api['start'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));

    panel.startRun();
    panel.startRun();

    const [first, retry] = api['start'].mock.calls.map(call => call[2] as string);
    expect(first).toEqual(expect.any(String));
    expect(retry).toBe(first);
  });

  it('anotherChallengeStartsTheOwnCalibrationOver', () => {
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    api['start'].mockReturnValue(of(run('RUNNING')));
    panel.useOwn();
    panel.applyGoldenSet();
    panel.startRun();
    expect(panel.step()).toBe('running');

    fixture.componentRef.setInput('challengeId', 'd0000000-0000-4000-8000-000000000002');
    fixture.detectChanges();

    expect(panel.step()).toBe('idle');
    expect(panel.run()).toBeNull();
    expect(panel.overlay()).toBeNull();
  });

  it('onlyTheRunningActionShowsItsBusyTextWhileTheOthersWait', () => {
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    const pending = new Subject<ChallengeOverlay>();
    api['createDraft'].mockReturnValue(pending);

    panel.useOwn();

    expect(panel.busy()).toBe(true);
    expect(panel.running('draft')).toBe(true);
    expect(panel.running('goldenSet')).toBe(false);
    expect(panel.running('activate')).toBe(false);

    pending.next(overlay());
    pending.complete();

    expect(panel.busy()).toBe(false);
    expect(panel.running('draft')).toBe(false);
  });

  it('dropsAnAnswerThatArrivesAfterMovingToAnotherChallenge', () => {
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    const pending = new Subject<ChallengeOverlay>();
    api['createDraft'].mockReturnValue(pending);
    panel.useOwn();

    fixture.componentRef.setInput('challengeId', 'd0000000-0000-4000-8000-000000000002');
    fixture.detectChanges();
    pending.next(overlay());

    expect(panel.step()).toBe('idle');
    expect(panel.overlay()).toBeNull();
  });

  it('aRetryAfterChangingTheGoldenSetStartsANewRunWithANewKey', () => {
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    api['start'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));
    panel.useOwn();
    panel.pickGoldenSet('g1');
    panel.applyGoldenSet();
    panel.startRun();

    api['useGoldenSet'].mockReturnValue(of(overlay({ goldenSetVersionId: 'g3' })));
    panel.pickGoldenSet('g3');
    panel.applyGoldenSet();
    panel.startRun();

    const [first, retry] = api['start'].mock.calls.map(call => call[2] as string);
    expect(retry).not.toBe(first);
  });

  it('withoutAnActiveCourseCalibrationThe404AloneShowsTheEmptyState', () => {
    const host = render(
      { source: 'COURSE', calibration_run_id: 'older-run' },
      undefined,
      new HttpErrorResponse({ status: 404, error: null }),
    );

    expect(panel.withoutCourseCalibration()).toBe(true);
    expect(panel.failed()).toBe(false);
    expect(text(host)).toContain('courses.calibration.challenge.none.title');
  });

  it('aStaleDraftOffersTheRebase_andTheRebaseUsesTheCurrentRevision', () => {
    const host = render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    api['start'].mockReturnValue(throwError(() => conflict('CALIBRATION_REBASE_REQUIRED')));

    panel.startRun();
    fixture.detectChanges();

    expect(text(host)).toContain('courses.calibration.challenge.errors.rebaseRequired');
    expect(text(host)).not.toContain('texto del servidor');
    panel.rebase();
    expect(api['rebase']).toHaveBeenCalledWith(COURSE, CHALLENGE, ACTIVE_RUN, 3);
    expect(panel.problem()).toBeNull();
  });

  it('theRebaseWaitsForTheDraft_andExplainsWhenItCannotBeRead', () => {
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    api['start'].mockReturnValue(throwError(() => conflict('CALIBRATION_REBASE_REQUIRED')));
    panel.startRun();
    draft.value.set(undefined);
    expect(panel.rebaseReady()).toBe(false);

    panel.rebase();
    expect(api['rebase']).not.toHaveBeenCalled();

    draft.error.set(conflict('CALIBRATION_CHALLENGE_LOCKED'));
    panel.rebase();
    expect(api['rebase']).not.toHaveBeenCalled();
    expect(panel.problem()).toBe('CALIBRATION_CHALLENGE_LOCKED');
  });

  describe('inheritingTheCoursesCalibrationAgain', () => {
    const KEY = 'courses.calibration.challenge.inheritConfirm';

    const dialog = (host: HTMLElement): Element | null =>
      host.querySelector('[role="alertdialog"]');

    const dialogButton = (host: HTMLElement, key: string): HTMLButtonElement | undefined =>
      Array.from(dialog(host)?.querySelectorAll<HTMLButtonElement>('button') ?? []).find(item =>
        item.textContent?.includes(key),
      );

    function openDialog(host: HTMLElement): void {
      Array.from(host.querySelectorAll<HTMLButtonElement>('.inherit button'))
        .find(item => item.textContent?.trim() === 'courses.calibration.challenge.inherit')
        ?.click();
      fixture.detectChanges();
    }

    it('asksInAModalAndNotInAnInlineCallout', () => {
      const host = render({ source: 'CHALLENGE', calibration_run_id: 'r9' });
      expect(dialog(host)).toBeNull();

      openDialog(host);

      expect(dialog(host)).not.toBeNull();
      expect(text(dialog(host) as HTMLElement)).toContain(`${KEY}.title`);
      expect(text(dialog(host) as HTMLElement)).toContain(`${KEY}.body`);
      expect(host.querySelector('.inherit generic-callout')).toBeNull();
      expect(dialogButton(host, `${KEY}.confirm`)?.classList.contains('tpi-btn-danger')).toBe(
        false,
      );
      expect(api['inherit']).not.toHaveBeenCalled();
    });

    it('cancellingClosesItWithoutInheriting', () => {
      const host = render({ source: 'CHALLENGE', calibration_run_id: 'r9' });
      openDialog(host);

      dialogButton(host, `${KEY}.cancel`)?.click();
      fixture.detectChanges();

      expect(dialog(host)).toBeNull();
      expect(api['inherit']).not.toHaveBeenCalled();
    });

    it('staysOpenWhileInheritingShowingTheBusyTextAndLockedThenClosesOnSuccess', () => {
      const host = render({ source: 'CHALLENGE', calibration_run_id: 'r9' });
      const answer = new Subject<{ source: 'COURSE'; calibration_run_id: string }>();
      api['inherit'].mockReturnValue(answer);
      openDialog(host);

      dialogButton(host, `${KEY}.confirm`)?.click();
      fixture.detectChanges();

      expect(api['inherit']).toHaveBeenCalledTimes(1);
      expect(dialog(host)).not.toBeNull();
      expect(text(dialog(host) as HTMLElement)).toContain(`${KEY}.inheriting`);
      expect(dialogButton(host, `${KEY}.inheriting`)?.disabled).toBe(true);
      expect(dialogButton(host, `${KEY}.cancel`)?.disabled).toBe(true);

      answer.next({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
      answer.complete();
      fixture.detectChanges();

      expect(dialog(host)).toBeNull();
    });

    it('aFailureClosesItSoTheErrorOfThePanelIsSeen', () => {
      const host = render({ source: 'CHALLENGE', calibration_run_id: 'r9' });
      api['inherit'].mockReturnValue(throwError(() => conflict('CALIBRATION_CHALLENGE_LOCKED')));
      openDialog(host);

      dialogButton(host, `${KEY}.confirm`)?.click();
      fixture.detectChanges();

      expect(dialog(host)).toBeNull();
      expect(text(host)).toContain('courses.calibration.challenge.errors.challengeLocked');
    });
  });

  it('aLockedChallengeExplainsItKeepsItsCalibration', () => {
    const host = render({ source: 'CHALLENGE', calibration_run_id: 'r9' });
    api['inherit'].mockReturnValue(throwError(() => conflict('CALIBRATION_CHALLENGE_LOCKED')));

    panel.askInherit();
    panel.inherit();
    fixture.detectChanges();

    expect(text(host)).toContain('courses.calibration.challenge.errors.challengeLocked');
  });

  it('aMissingCourseCalibrationAnsweredByTheServerShowsTheEmptyState', () => {
    const host = render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    api['createDraft'].mockReturnValue(
      throwError(() => conflict('CALIBRATION_PRECONDITION_REQUIRED')),
    );

    panel.useOwn();
    fixture.detectChanges();

    expect(text(host)).toContain('courses.calibration.challenge.none.title');
  });

  it('theNoCalibrationStateClearsOnceTheCourseActivatesOne', () => {
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    api['createDraft'].mockReturnValue(
      throwError(() => conflict('CALIBRATION_PRECONDITION_REQUIRED')),
    );
    panel.useOwn();
    expect(panel.withoutCourseCalibration()).toBe(true);

    active.value.set({
      course_id: COURSE,
      calibration_run_id: 'a0000000-0000-4000-8000-000000000002',
      activated_at: '2026-10-18T12:00:00Z',
    });

    expect(panel.withoutCourseCalibration()).toBe(false);
  });

  it('retryAsksAgainWhetherTheCourseHasACalibration', () => {
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    api['createDraft'].mockReturnValue(
      throwError(() => conflict('CALIBRATION_PRECONDITION_REQUIRED')),
    );
    panel.useOwn();

    panel.retry();

    expect(panel.withoutCourseCalibration()).toBe(false);
    expect(active.reload).toHaveBeenCalled();
  });

  it('anUnknownCodeShowsTheGenericText', () => {
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    api['createDraft'].mockReturnValue(throwError(() => conflict('SOMETHING_ELSE')));

    panel.useOwn();

    expect(panel.problemKey()).toBe('courses.calibration.challenge.errors.generic');
  });

  it('withoutWritePermissionItOnlyShowsWhatIsInUse', () => {
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    fixture.componentRef.setInput('canWrite', false);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('.own')).toBeNull();
    expect(text(host)).toContain('courses.calibration.challenge.readOnly');
  });

  it('isReadOnlyWhenTheHostDoesNotPassThePermission', () => {
    render({ source: 'COURSE', calibration_run_id: ACTIVE_RUN });
    const bare = TestBed.createComponent(ChallengeCalibrationPanelComponent);
    bare.componentRef.setInput('courseId', COURSE);
    bare.componentRef.setInput('challengeId', CHALLENGE);
    bare.detectChanges();
    const host = bare.nativeElement as HTMLElement;

    expect(bare.componentInstance.canWrite()).toBe(false);
    expect(host.querySelector('.own')).toBeNull();
    expect(text(host)).toContain('courses.calibration.challenge.readOnly');
  });
});
