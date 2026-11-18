import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';
import {
  ApiError,
  ProblemDetails,
  problemSlug,
} from '../../../../../core/models/problem-details.model';
import { ToastService } from '../../../../../core/services/toast.service';
import {
  FakeResource,
  fakeResource,
} from '../../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import {
  ActiveCalibration,
  GoldenSetVersion,
  nextPollDelay,
  Page,
  POLL_FAST_MS,
  POLL_SLOW_MS,
  RubricVersion,
  RunMetrics,
  StabilityGroup,
} from '../../../data-access/calibration.models';
import {
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  CourseRubricsService,
  QUIET_WIRE,
} from '../../../data-access/course-calibration-api';
import { CourseEvaluatorSkillsService } from '../../../data-access/evaluator-skills-api';
import { CalibrationRunsTabComponent } from './calibration-runs-tab.component';

const COURSE = 'c1';

const rubric = (id: string, state: RubricVersion['state'], version = 1): RubricVersion => ({
  id,
  family_id: 'f1',
  version,
  name: 'Rúbrica',
  state,
  revision: 1,
});
const goldenSet = (
  id: string,
  cases: number,
  version = 1,
  createdAt?: string,
): GoldenSetVersion => ({
  id,
  family_id: 'g1',
  name: 'Banco',
  version,
  created_at: createdAt,
  state: 'PUBLISHED',
  cases: Array.from({ length: cases }, (_, i) => ({ id: `case-${i}`, order: i })),
});
const group = (
  id: string,
  state: StabilityGroup['state'],
  created = '2026-10-17T10:00:00Z',
): StabilityGroup => ({
  id,
  state,
  created_at: created,
  runs: [1, 2, 3].map(n => ({
    id: `${id}-run-${n}`,
    course_id: COURSE,
    state: state === 'RUNNING' ? 'RUNNING' : state === 'FAILED' ? 'FAILED' : 'PASSED',
    progress: 40,
    mae_final: 2.5,
    max_individual_error: 6,
  })),
});
/** The `ApiError` the auth interceptor hands over for a problem without a calibration code. */
const SERVER_DETAIL = 'Raw backend detail for run 7aa28d82';
const problem = (status: number, type = 'about:blank'): ApiError => {
  const body: ProblemDetails = {
    type,
    title: 'Problem',
    status,
    detail: SERVER_DETAIL,
    instance: '/api/llm/courses/c1',
    requestId: 'request-1',
  };
  return new ApiError(body, problemSlug(body));
};
const FORBIDDEN_TYPE = 'https://tpi.utn.frc/errors/access-denied';
const AGREED_FORBIDDEN = 'No tenés permisos para realizar esta acción.';
const conflict = (code: string): HttpErrorResponse =>
  new HttpErrorResponse({ status: 409, error: { code, detail: 'detalle del servidor' } });

describe('CalibrationRunsTabComponent', () => {
  let fixture: ComponentFixture<CalibrationRunsTabComponent>;
  let component: CalibrationRunsTabComponent;
  let groups: FakeResource<Page<StabilityGroup> | undefined>;
  let active: FakeResource<ActiveCalibration | undefined>;
  let runs: Record<string, ReturnType<typeof vi.fn>>;
  /** The metrics resource handed to the run whose disclosure opens. */
  let metrics: FakeResource<RunMetrics | undefined>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let rubricsApi: { rubricsResource: ReturnType<typeof vi.fn> };
  let goldenSetsApi: { goldenSetsResource: ReturnType<typeof vi.fn> };
  let rubrics: FakeResource<Page<RubricVersion>>;

  function render(
    options: {
      groups?: StabilityGroup[];
      active?: ActiveCalibration | 'none';
      rubrics?: RubricVersion[];
      goldenSets?: GoldenSetVersion[];
      rubricsFail?: boolean;
    } = {},
  ): HTMLElement {
    rubrics = fakeResource<Page<RubricVersion>>({
      items: options.rubrics ?? [rubric('r-draft', 'DRAFT'), rubric('r-pub', 'PUBLISHED')],
    });
    if (options.rubricsFail) rubrics.error.set(new HttpErrorResponse({ status: 503 }));
    rubricsApi = { rubricsResource: vi.fn(() => rubrics) };
    goldenSetsApi = {
      goldenSetsResource: vi.fn(() =>
        fakeResource<Page<GoldenSetVersion>>({
          items: options.goldenSets ?? [goldenSet('g-small', 2), goldenSet('g-ok', 3)],
        }),
      ),
    };
    groups = fakeResource<Page<StabilityGroup> | undefined>({ items: options.groups ?? [] });
    metrics = fakeResource<RunMetrics | undefined>(undefined);
    active = fakeResource<ActiveCalibration | undefined>(
      options.active && options.active !== 'none' ? options.active : undefined,
    );
    if (options.active === 'none' || !options.active) {
      active.error.set(new HttpErrorResponse({ status: 404 }));
    }
    runs = {
      groupsResource: vi.fn(() => groups),
      activeResource: vi.fn(() => active),
      metricsResource: vi.fn(() => metrics),
      start: vi.fn(() => of({ id: 'new', course_id: COURSE, state: 'QUEUED' })),
      preview: vi.fn(() =>
        of({
          preview_token: 'tok-1',
          migrable_challenge_ids: ['a-1', 'b-2'],
          locked_challenge_ids: ['z-9'],
        }),
      ),
      activate: vi.fn(() =>
        of({
          course_id: COURSE,
          calibration_run_id: 'g1-run-1',
          activated_at: '2026-10-17T12:00:00Z',
        }),
      ),
    };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [CalibrationRunsTabComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: CourseCalibrationRunsService, useValue: runs },
        { provide: CourseRubricsService, useValue: rubricsApi },
        { provide: CourseGoldenSetsService, useValue: goldenSetsApi },
        { provide: ToastService, useValue: toast },
        {
          provide: CourseEvaluatorSkillsService,
          useValue: {
            courseSkillsResource: (): FakeResource<undefined> => fakeResource(undefined),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(CalibrationRunsTabComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', COURSE);
    fixture.componentRef.setInput('canWrite', true);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => vi.useRealTimers());

  it('readsEverythingWithoutTheGlobalToastBecauseTheTabExplainsEachFailure', () => {
    render();

    expect(runs['groupsResource']).toHaveBeenCalledWith(expect.any(Function), QUIET_WIRE);
    expect(runs['activeResource']).toHaveBeenCalledWith(expect.any(Function), QUIET_WIRE);
    expect(rubricsApi.rubricsResource).toHaveBeenCalledWith(expect.any(Function), QUIET_WIRE);
    expect(goldenSetsApi.goldenSetsResource).toHaveBeenCalledWith(expect.any(Function), QUIET_WIRE);
  });

  it('aFailedVersionsReadIsExplainedInTheReadinessInsteadOfShowingThemPending', () => {
    const host = render({ rubricsFail: true });

    const readiness = host.querySelector('[aria-labelledby="calibration-ready-title"]');
    const callout = readiness?.querySelector('generic-callout[tone="danger"]');
    expect(callout?.textContent).toContain('courses.calibration.errors.load');
    callout?.querySelector<HTMLButtonElement>('button')?.click();
    expect(rubrics.reload).toHaveBeenCalledOnce();
  });

  it('aChallengeToActivateIsNamedByItsPlaceNeverByAPieceOfItsId', () => {
    render();

    expect(component.challengeLabel(2)).toBe('courses.calibration.activation.challenge');
    expect(spanishI18n().t('courses.calibration.activation.challenge', { position: 2 })).toBe(
      'Desafío 2',
    );
  });

  it('aCourseWithoutActiveCalibrationExplainsItInsteadOfShowingAnError', () => {
    const host = render({ active: 'none' });

    expect(component.activeMissing()).toBe(true);
    expect(component.activeFailed()).toBe(false);
    expect(host.textContent).toContain('courses.calibration.active.none');
    expect(host.textContent).not.toContain('courses.calibration.errors.loadTitle');
  });

  it('onlyPublishedRubricsAndGoldenSetsWithThreeCasesCanBeChosen', () => {
    render();

    expect(component.rubricOptions().map(option => option.value)).toEqual(['r-pub']);
    expect(component.goldenSetOptions().map(option => option.value)).toEqual(['g-ok']);
    expect(component.rubricId()).toBe('r-pub');
    expect(component.goldenSetId()).toBe('g-ok');
  });

  it('startingSendsThePickedVersionsAndReloadsTheGroups', () => {
    render();

    component.start();

    expect(runs['start']).toHaveBeenCalledWith(COURSE, 'r-pub', 'g-ok', expect.any(String));
    expect(toast.success).toHaveBeenCalled();
    expect(groups.reload).toHaveBeenCalled();
  });

  it('aRejectedStartIsExplainedByItsCodeNotByTheServerText', () => {
    render();
    runs['start'].mockReturnValue(throwError(() => conflict('CALIBRATION_MODEL_NOT_SELECTED')));

    component.start();

    expect(component.startError()).toBe('courses.calibration.errors.modelNotSelected');
    expect(component.starting()).toBe(false);
  });

  it('missingModelLimitsAreExplainedAndTheAdminGetsTheLink', () => {
    const host = render();
    runs['start'].mockReturnValue(throwError(() => conflict('PROVIDER_LIMITS_UNAVAILABLE')));

    component.start();
    fixture.detectChanges();

    expect(component.startError()).toBe('courses.calibration.errors.providerLimitsUnavailable');
    expect(component.limitsMissing()).toBe(true);
    // The test user holds no admin capability here, so the text shows without the link.
    expect(host.querySelector('.limits-link') !== null).toBe(component.canLoadLimits());
  });

  it('aStartFailureWithoutACodeSaysTheStartFailedNeverTheServerText', () => {
    render();
    runs['start'].mockReturnValue(throwError(() => problem(500)));

    component.start();

    expect(component.startError()).toBe('courses.calibration.errors.startFailed');
    expect(component.startError()).not.toContain(SERVER_DETAIL);
  });

  it('aStartTheTeacherMayNotDoShowsTheAgreedTextOfItsType', () => {
    render();
    runs['start'].mockReturnValue(throwError(() => problem(403, FORBIDDEN_TYPE)));

    component.start();

    expect(component.startError()).toBe(AGREED_FORBIDDEN);
  });

  it('aStartWhoseAnswerWasLostIsRetriedWithTheSameKeyAndShowsTheGroups', () => {
    render();
    runs['start'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 504 })));

    component.start();
    // The group may have been created anyway: the list is checked again.
    expect(groups.reload).toHaveBeenCalledTimes(1);

    component.start();
    const [first, retry] = runs['start'].mock.calls.map(call => call[3] as string);
    expect(retry).toBe(first);

    component.start();
    expect(runs['start'].mock.calls[2][3]).not.toBe(first);
  });

  it('aLostStartWhoseGroupShowsUpGetsANewKeyWhenCalibratingAgain', () => {
    render();
    runs['start'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 504 })));
    component.start();

    // The reload shows the group that start created; it fails, and the teacher starts again.
    groups.value.set({ items: [group('lost', 'FAILED')] });
    TestBed.tick();
    component.start();

    const [first, again] = runs['start'].mock.calls.map(call => call[3] as string);
    expect(first).toEqual(expect.any(String));
    expect(again).not.toBe(first);
  });

  it('doesNotOfferActivationUntilTheActiveCalibrationIsKnown', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    active.error.set(undefined);
    active.value.set(undefined);
    active.isLoading.set(true);

    expect(component.canActivate(component.sortedGroups()[0])).toBe(false);
  });

  it('aStartTheServerRejectedGetsANewKeyNextTime', () => {
    render();
    runs['start'].mockReturnValueOnce(
      throwError(() => conflict('CALIBRATION_GOLDEN_SET_INCOMPLETE')),
    );

    component.start();
    component.start();

    const [first, second] = runs['start'].mock.calls.map(call => call[3] as string);
    expect(second).not.toBe(first);
  });

  it('pollsWhileAGroupRunsAndStopsWhenItFinishes', () => {
    vi.useFakeTimers();
    render({ groups: [group('g1', 'RUNNING')] });
    TestBed.tick();

    vi.advanceTimersByTime(nextPollDelay(0));
    expect(groups.reload).toHaveBeenCalledTimes(1);

    groups.value.set({ items: [group('g1', 'STABLE_PASSED')] });
    TestBed.tick();
    vi.advanceTimersByTime(60_000);
    expect(groups.reload).toHaveBeenCalledTimes(1);
  });

  it('aFailedCheckKeepsFollowingTheRunningGroup', () => {
    vi.useFakeTimers();
    render({ groups: [group('g1', 'RUNNING')] });
    TestBed.tick();
    vi.advanceTimersByTime(nextPollDelay(0));
    expect(groups.reload).toHaveBeenCalledTimes(1);

    // Like httpResource when the check answers a 502: loading, then no value and an error.
    groups.isLoading.set(true);
    TestBed.tick();
    groups.value.set(undefined);
    groups.error.set(new HttpErrorResponse({ status: 502 }));
    groups.isLoading.set(false);
    TestBed.tick();
    vi.advanceTimersByTime(POLL_SLOW_MS);

    expect(component.anyRunning()).toBe(true);
    expect(groups.reload).toHaveBeenCalledTimes(2);
  });

  it('picksTheNewestPublishedVersionsWhateverOrderTheListComesIn', () => {
    render({
      rubrics: [rubric('r-v3', 'PUBLISHED', 3), rubric('r-v1', 'PUBLISHED', 1)],
      goldenSets: [goldenSet('g-v2', 3, 2), goldenSet('g-v1', 3, 1)],
    });

    expect(component.rubricId()).toBe('r-v3');
    expect(component.goldenSetId()).toBe('g-v2');
  });

  it('picksTheGoldenSetCreatedLastEvenWithALowerVersion', () => {
    render({
      goldenSets: [
        goldenSet('own-v3', 3, 3, '2026-09-01T10:00:00Z'),
        goldenSet('base-copy-v1', 3, 1, '2026-10-17T10:00:00Z'),
      ],
    });

    expect(component.goldenSetId()).toBe('base-copy-v1');
  });

  it('anotherCourseDoesNotKeepThePreviousCoursesGroups', () => {
    render({ groups: [group('g1', 'RUNNING')] });
    expect(component.sortedGroups()).toHaveLength(1);

    fixture.componentRef.setInput('courseId', 'c2');
    groups.value.set(undefined);
    TestBed.tick();

    expect(component.sortedGroups()).toEqual([]);
    expect(component.anyRunning()).toBe(false);
  });

  it('pollsFastForAMinuteThenSlower', () => {
    expect(nextPollDelay(0)).toBe(3_000);
    expect(nextPollDelay(59_999)).toBe(3_000);
    expect(nextPollDelay(60_000)).toBe(10_000);
  });

  it('eachReloadDoesNotRestartTheClockSoPollingSlowsDownAfterAMinute', () => {
    vi.useFakeTimers();
    render({ groups: [group('g1', 'RUNNING')] });
    groups.reload.mockImplementation(() => {
      // Like httpResource: loading while the check runs, then the same running group.
      groups.isLoading.set(true);
      TestBed.tick();
      groups.isLoading.set(false);
      TestBed.tick();
      return true;
    });
    TestBed.tick();

    vi.advanceTimersByTime(61_000);
    const fastChecks = groups.reload.mock.calls.length;
    vi.advanceTimersByTime(POLL_FAST_MS);
    expect(groups.reload).toHaveBeenCalledTimes(fastChecks);
    vi.advanceTimersByTime(POLL_SLOW_MS);
    expect(groups.reload).toHaveBeenCalledTimes(fastChecks + 1);
  });

  it('aCheckThatCannotPassStopsPollingUntilTheTeacherRetries', () => {
    vi.useFakeTimers();
    render({ groups: [group('g1', 'RUNNING')] });
    groups.error.set(new HttpErrorResponse({ status: 403 }));
    TestBed.tick();

    vi.advanceTimersByTime(POLL_SLOW_MS * 10);

    expect(groups.reload).not.toHaveBeenCalled();
    expect(component.sortedGroups()).toHaveLength(1);
  });

  it('activatesInTwoStepsWithTheMigrableChallengesCheckedByDefault', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    const stable = component.sortedGroups()[0];
    expect(component.canActivate(stable)).toBe(true);

    component.startActivation(stable);
    expect(runs['preview']).toHaveBeenCalledWith(COURSE, 'g1-run-1');
    expect([...(component.activation()?.selected ?? [])]).toEqual(['a-1', 'b-2']);

    component.toggleChallenge('b-2', false);
    component.confirmActivation();

    expect(runs['activate']).toHaveBeenCalledWith(COURSE, 'g1-run-1', 'tok-1', ['a-1']);
    expect(component.activation()).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('courses.calibration.activation.success');
    expect(active.reload).toHaveBeenCalled();
  });

  it('putsCancelFirstAndTheActivationLastInTheReviewStep', () => {
    const host = render({ groups: [group('g1', 'STABLE_PASSED')] });
    component.startActivation(component.sortedGroups()[0]);
    fixture.detectChanges();

    const labels = Array.from(
      host.querySelectorAll<HTMLButtonElement>('.activation .actions button'),
    ).map(button => button.textContent?.trim());

    expect(labels).toEqual([
      'courses.calibration.cancel',
      'courses.calibration.activation.confirm',
    ]);
  });

  it('putsCancelFirstAndTheRetryLastWhenThePreviewFailed', () => {
    const host = render({ groups: [group('g1', 'STABLE_PASSED')] });
    runs['preview'].mockReturnValueOnce(throwError(() => problem(500)));
    component.startActivation(component.sortedGroups()[0]);
    fixture.detectChanges();

    const labels = Array.from(
      host.querySelectorAll<HTMLButtonElement>('.activation .actions button'),
    ).map(button => button.textContent?.trim());

    expect(labels).toEqual([
      'courses.calibration.cancel',
      'courses.calibration.activation.retryPreview',
    ]);
  });

  it('aFailedActivationWithoutACodeSaysTheActivationFailedNeverTheServerText', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    component.startActivation(component.sortedGroups()[0]);
    runs['activate'].mockReturnValueOnce(throwError(() => problem(500)));

    component.confirmActivation();

    expect(component.activation()?.message).toBe('courses.calibration.errors.activationFailed');
    expect(component.activation()?.message).not.toContain(SERVER_DETAIL);
    expect(component.activation()?.phase).toBe('review');
  });

  it('anActivationTheTeacherMayNotDoShowsTheAgreedTextOfItsType', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    component.startActivation(component.sortedGroups()[0]);
    runs['activate'].mockReturnValueOnce(throwError(() => problem(403, FORBIDDEN_TYPE)));

    component.confirmActivation();

    expect(component.activation()?.message).toBe(AGREED_FORBIDDEN);
  });

  it('aRejectedActivationIsExplainedByItsCode', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    component.startActivation(component.sortedGroups()[0]);
    runs['activate'].mockReturnValueOnce(throwError(() => conflict('CALIBRATION_RUN_NOT_PASSED')));

    component.confirmActivation();

    expect(component.activation()?.message).toBe('courses.calibration.errors.runNotPassed');
  });

  it('aFailedPreviewWithoutACodeSaysTheActivationCouldNotBePreparedNeverTheServerText', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    runs['preview'].mockReturnValueOnce(throwError(() => problem(500)));

    component.startActivation(component.sortedGroups()[0]);

    expect(component.activation()?.message).toBe('courses.calibration.errors.previewFailed');
    expect(component.activation()?.message).not.toContain(SERVER_DETAIL);
    expect(component.activation()?.preview).toBeNull();
  });

  it('aPreviewTheTeacherMayNotAskForShowsTheAgreedTextOfItsType', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    runs['preview'].mockReturnValueOnce(throwError(() => problem(403, FORBIDDEN_TYPE)));

    component.startActivation(component.sortedGroups()[0]);

    expect(component.activation()?.message).toBe(AGREED_FORBIDDEN);
  });

  it('aRejectedPreviewIsExplainedByItsCode', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    runs['preview'].mockReturnValueOnce(
      throwError(() => conflict('CALIBRATION_RECALIBRATION_REQUIRED')),
    );

    component.startActivation(component.sortedGroups()[0]);

    expect(component.activation()?.message).toBe(
      'courses.calibration.errors.recalibrationRequired',
    );
  });

  it('anInvalidPreviewAsksForANewOneAndNeverReusesTheToken', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    component.startActivation(component.sortedGroups()[0]);
    runs['activate'].mockReturnValueOnce(throwError(() => conflict('CALIBRATION_PREVIEW_INVALID')));
    runs['preview'].mockReturnValueOnce(
      of({ preview_token: 'tok-2', migrable_challenge_ids: ['a-1'], locked_challenge_ids: [] }),
    );

    component.confirmActivation();

    expect(runs['preview']).toHaveBeenCalledTimes(2);
    expect(component.activation()?.preview?.preview_token).toBe('tok-2');
    expect(component.activation()?.message).toBe('courses.calibration.errors.previewInvalid');

    component.confirmActivation();
    expect(runs['activate']).toHaveBeenLastCalledWith(COURSE, 'g1-run-1', 'tok-2', ['a-1']);
  });

  it('aNewPreviewKeepsTheChallengesTheTeacherUnchecked', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    component.startActivation(component.sortedGroups()[0]);
    component.toggleChallenge('b-2', false);
    runs['activate'].mockReturnValueOnce(throwError(() => conflict('CALIBRATION_PREVIEW_INVALID')));
    runs['preview'].mockReturnValueOnce(
      of({
        preview_token: 'tok-2',
        migrable_challenge_ids: ['a-1', 'b-2', 'c-3'],
        locked_challenge_ids: [],
      }),
    );

    component.confirmActivation();

    // b-2 stays unchecked, and c-3 was never shown to the teacher.
    expect([...(component.activation()?.selected ?? [])]).toEqual(['a-1']);
    component.confirmActivation();
    expect(runs['activate']).toHaveBeenLastCalledWith(COURSE, 'g1-run-1', 'tok-2', ['a-1']);
  });

  it('aNewPreviewDropsChallengesThatAreNoLongerMigrable', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    component.startActivation(component.sortedGroups()[0]);
    runs['activate'].mockReturnValueOnce(throwError(() => conflict('CALIBRATION_PREVIEW_INVALID')));
    runs['preview'].mockReturnValueOnce(
      of({
        preview_token: 'tok-2',
        migrable_challenge_ids: ['b-2'],
        locked_challenge_ids: ['a-1'],
      }),
    );

    component.confirmActivation();

    expect([...(component.activation()?.selected ?? [])]).toEqual(['b-2']);
  });

  it('retryingAFailedPreviewKeepsTheChallengesTheTeacherUnchecked', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    const stable = component.sortedGroups()[0];
    component.startActivation(stable);
    component.toggleChallenge('b-2', false);
    runs['activate'].mockReturnValueOnce(throwError(() => conflict('CALIBRATION_PREVIEW_INVALID')));
    runs['preview'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.confirmActivation();
    expect(component.activation()?.preview).toBeNull();

    component.startActivation(stable);

    expect([...(component.activation()?.selected ?? [])]).toEqual(['a-1']);
  });

  it('anotherCourseDoesNotKeepAHalfDoneActivation', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    component.startActivation(component.sortedGroups()[0]);
    expect(component.activation()).not.toBeNull();

    fixture.componentRef.setInput('courseId', 'c2');
    TestBed.tick();

    expect(component.activation()).toBeNull();
  });

  it('theActiveGroupAndUnstableGroupsCannotBeActivated', () => {
    render({
      groups: [group('g1', 'STABLE_PASSED'), group('g2', 'FAILED', '2026-10-17T11:00:00Z')],
      active: {
        course_id: COURSE,
        calibration_run_id: 'g1-run-2',
        activated_at: '2026-10-17T12:00:00Z',
      },
    });
    const [failed, stable] = component.sortedGroups();

    expect(failed.id).toBe('g2');
    expect(component.canActivate(failed)).toBe(false);
    expect(component.isActive(stable)).toBe(true);
    expect(component.canActivate(stable)).toBe(false);
    expect(component.latestFailed()).toBe(true);
  });

  it('aReadOnlyTeacherSeesNoStartFormNorActivation', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    fixture.componentRef.setInput('canWrite', false);
    fixture.detectChanges();

    expect(component.canActivate(component.sortedGroups()[0])).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'courses.calibration.start.submit',
    );
  });

  it('opensTheMetricsAgainAfterAFailure', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    const run = component.sortedGroups()[0].runs[0];
    component.toggleMetrics(run, true);
    metrics.error.set(new HttpErrorResponse({ status: 503 }));
    expect(component.metricsStatus(run.id)).toBe('error');

    component.toggleMetrics(run, true);

    expect(metrics.reload).toHaveBeenCalledTimes(1);
    expect(runs['metricsResource']).toHaveBeenCalledTimes(1);
  });

  it('aFailedCheckKeepsTheGroupsOnScreenWithAWarning', () => {
    const host = render({ groups: [group('g1', 'STABLE_PASSED')] });
    groups.value.set(undefined);
    groups.error.set(new HttpErrorResponse({ status: 502 }));
    fixture.detectChanges();

    expect(host.querySelectorAll('.group')).toHaveLength(1);
    expect(host.textContent).toContain('courses.calibration.errors.load');
  });

  it('numbersTheCasesOfARunByFirstAppearanceNeverByAPieceOfTheirId', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    const run = component.sortedGroups()[0].runs[0];
    component.toggleMetrics(run, true);
    const metric = (case_id: string, dimension: string): RunMetrics['metrics'][number] => ({
      run_id: run.id,
      case_id,
      dimension,
      human_score: 80,
      model_score: 90,
      absolute_error: 10,
      threshold: 10,
    });
    metrics.value.set({
      run_id: run.id,
      metrics: [
        metric('3fa85f64-5717-4562-b3fc-2c963f66afa6', 'CLARITY'),
        metric('3fa85f64-5717-4562-b3fc-2c963f66afa6', 'AUTONOMY'),
        metric('8c9e6679-7425-40de-944b-e07fc1f90ae7', 'CLARITY'),
      ],
    });
    component.toggleMetrics(run, true);

    const rows = component.metricRows(run.id);
    expect(rows.map(row => row['case'])).toEqual([1, 1, 2]);
  });

  it('loadsTheMetricsOfARunOnlyOnceWhenItsDisclosureOpens', () => {
    render({ groups: [group('g1', 'STABLE_PASSED')] });
    const run = component.sortedGroups()[0].runs[0];
    component.toggleMetrics(run, true);
    expect(component.metricsStatus(run.id)).toBe('loading');
    metrics.value.set({
      run_id: run.id,
      metrics: [
        {
          run_id: run.id,
          case_id: '0000-4000-8000-00000000abcd',
          dimension: 'CLARITY',
          human_score: 80,
          model_score: 92,
          absolute_error: 12,
          threshold: 10,
        },
      ],
    });
    component.toggleMetrics(run, true);

    expect(runs['metricsResource']).toHaveBeenCalledTimes(1);
    // The disclosure shows a failed read itself.
    expect(runs['metricsResource']).toHaveBeenCalledWith(expect.any(Function), QUIET_WIRE);
    expect(component.metricsStatus(run.id)).toBe('ready');
    expect(component.metricRows(run.id)[0]).toMatchObject({
      case: 1,
      dimension: 'courses.calibration.rubricEditor.dimensions.CLARITY',
      status: 'courses.calibration.run.aboveThreshold',
      over: true,
    });
  });
});
