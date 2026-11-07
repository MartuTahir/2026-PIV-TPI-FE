import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import {
  ActiveCalibration,
  GoldenSetVersion,
  Page,
  POLL_FAST_MS,
  RubricVersion,
} from '../../data-access/calibration.models';
import { CourseShadowRunsService } from '../../data-access/catalogs-api';
import { ShadowRun } from '../../data-access/catalogs.models';
import {
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  CourseRubricsService,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';
import { ShadowRunsPageComponent } from './shadow-runs-page.component';

const rubric = (id: string, version: number, state: RubricVersion['state']): RubricVersion => ({
  id,
  family_id: 'f',
  version,
  name: `Rúbrica ${id}`,
  state,
  revision: 1,
});

const run = (id: string, state: ShadowRun['state'], extra: Partial<ShadowRun> = {}): ShadowRun => ({
  id,
  course_id: 'c1',
  baseline_rubric_version_id: 'r1',
  candidate_rubric_version_id: 'r2',
  source: 'GOLDEN_SET',
  golden_set_version_id: 'g1',
  sample_size: 100,
  divergence_threshold: 10,
  state,
  progress: state === 'RUNNING' ? 40 : 100,
  created_at: `2026-10-1${id.length}T10:00:00Z`,
  ...extra,
});

const SUMMARY = {
  total_cases: 3,
  compared_cases: 3,
  failed_cases: 0,
  mae: 4.2,
  bias: -1.5,
  max_divergence: 12,
  share_over_threshold: 0.5,
  baseline_mae_vs_human: 3,
  candidate_mae_vs_human: 2.5,
  most_divergent: [{ source_ref: 'case-1', baseline_final: 70, candidate_final: 58, delta: -12 }],
  recommendation: 'PROCEED_TO_CALIBRATION' as const,
};

describe('ShadowRunsPageComponent', () => {
  let fixture: ComponentFixture<ShadowRunsPageComponent>;
  let page: ShadowRunsPageComponent;
  let runs: FakeResource<Page<ShadowRun> | undefined>;
  let active: FakeResource<ActiveCalibration | undefined>;
  let rubricList: FakeResource<Page<RubricVersion> | undefined>;
  let start: Mock;
  let toast: { success: Mock };

  afterEach(() => vi.useRealTimers());

  function render(
    items: ShadowRun[] = [],
    options: { noActive?: boolean; canWrite?: boolean; goldenSets?: GoldenSetVersion[] } = {},
  ): HTMLElement {
    runs = fakeResource<Page<ShadowRun> | undefined>({ items });
    active = fakeResource<ActiveCalibration | undefined>(
      options.noActive
        ? undefined
        : { course_id: 'c1', calibration_run_id: 'run-1', activated_at: '2026-10-10T10:00:00Z' },
    );
    if (options.noActive) {
      active.error.set(new HttpErrorResponse({ status: 404 }));
    }
    rubricList = fakeResource<Page<RubricVersion> | undefined>({
      items: [rubric('r1', 1, 'PUBLISHED'), rubric('r2', 2, 'DRAFT')],
    });
    start = vi.fn(() => of(run('new', 'QUEUED')));
    toast = { success: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ShadowRunsPageComponent],
      providers: [
        provideFakeI18n(),
        {
          provide: CourseShadowRunsService,
          useValue: { runsResource: (): typeof runs => runs, start },
        },
        {
          provide: CourseRubricsService,
          useValue: {
            rubricsResource: vi.fn((): typeof rubricList => rubricList),
          },
        },
        {
          provide: CourseGoldenSetsService,
          useValue: {
            goldenSetsResource: (): FakeResource<Page<GoldenSetVersion>> =>
              fakeResource({
                items: options.goldenSets ?? [
                  {
                    id: 'g1',
                    family_id: 'gf',
                    name: 'Banco',
                    version: 1,
                    state: 'PUBLISHED',
                    cases: [0, 1, 2].map(i => ({ id: `c${i}`, order: i })),
                  },
                ],
              }),
          },
        },
        {
          provide: CourseCalibrationRunsService,
          useValue: { activeResource: (): typeof active => active },
        },
        { provide: ToastService, useValue: toast },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), canWrite: signal(options.canWrite ?? true) },
        },
      ],
    });
    fixture = TestBed.createComponent(ShadowRunsPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('readsTheRubricsQuietlyBecauseThePageSaysTheFailureItself', () => {
    render();

    const service = TestBed.inject(CourseRubricsService) as unknown as {
      rubricsResource: Mock;
    };
    expect(service.rubricsResource).toHaveBeenCalledWith(expect.any(Function), QUIET_WIRE);
  });

  it('saysTheRubricsCouldNotBeReadInsteadOfThereBeingNoCandidate', () => {
    const host = render();
    rubricList.value.set(undefined);
    rubricList.error.set(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();

    expect(host.textContent).toContain('courses.calibration.shadow.rubricsLoadError.title');
    expect(host.textContent).not.toContain('courses.calibration.shadow.noCandidate');

    const retry = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(item =>
      item.textContent?.includes('courses.calibration.retry'),
    );
    retry!.click();

    expect(rubricList.reload).toHaveBeenCalled();
  });

  it('saysItToAReadOnlyTeacherToo, since the run titles name the rubrics', () => {
    const host = render([run('r-1', 'COMPLETED')], { canWrite: false });
    rubricList.value.set(undefined);
    rubricList.error.set(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();

    expect(host.textContent).toContain('courses.calibration.shadow.rubricsLoadError.title');
    const retry = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(item =>
      item.textContent?.includes('courses.calibration.retry'),
    );
    retry!.click();
    expect(rubricList.reload).toHaveBeenCalled();
  });

  it('showsTheRubricsErrorOnlyOnce, not in the form and in the list', () => {
    const host = render([run('r-1', 'COMPLETED')]);
    rubricList.value.set(undefined);
    rubricList.error.set(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();

    const shown = (host.textContent ?? '').split(
      'courses.calibration.shadow.rubricsLoadError.title',
    );
    expect(shown.length - 1).toBe(1);
  });

  it('offersEveryRubricOfTheCourseNewestFirstWithItsState', () => {
    render();

    expect(page.rubricOptions().map(option => option.value)).toEqual(['r2', 'r1']);
    expect(page.candidateId()).toBe('r2');
    expect(page.goldenSetId()).toBe('g1');
  });

  it('startsARunWithTheGoldenSetAndOnlyTheFieldsTyped', () => {
    render();
    page.sampleSize.set('20');

    page.start();

    expect(start).toHaveBeenCalledWith(
      'c1',
      {
        candidate_rubric_version_id: 'r2',
        source: 'GOLDEN_SET',
        golden_set_version_id: 'g1',
        sample_size: 20,
      },
      expect.any(String),
    );
    expect(toast.success).toHaveBeenCalledWith('courses.calibration.shadow.started');
    expect(runs.reload).toHaveBeenCalled();
  });

  it('tutorConversationsGoWithoutAGoldenSet', () => {
    render();
    page.setSource('TUTOR_CONVERSATIONS');
    page.setSource('OTHER');
    page.threshold.set('5');

    page.start();

    expect(start.mock.calls[0][1]).toEqual({
      candidate_rubric_version_id: 'r2',
      source: 'TUTOR_CONVERSATIONS',
      divergence_threshold: 5,
    });
  });

  it('invalidNumbersBlockTheStart', () => {
    render();
    page.sampleSize.set('101');
    expect(page.formError()).toBe('courses.calibration.shadow.errors.sampleSize');
    page.sampleSize.set('2.5');
    expect(page.formError()).toBe('courses.calibration.shadow.errors.sampleSize');
    expect(page.canStart()).toBe(false);

    page.sampleSize.set('');
    page.threshold.set('0');
    expect(page.formError()).toBe('courses.calibration.shadow.errors.threshold');

    page.start();
    expect(start).not.toHaveBeenCalled();
  });

  it('withoutAnActiveCalibrationItSaysSoAndDoesNotStart', () => {
    const host = render([], { noActive: true });

    expect(host.textContent).toContain('courses.calibration.shadow.needsActive');
    expect(page.canStart()).toBe(false);
  });

  it.each([
    [409, 'courses.calibration.shadow.errors.noActive'],
    [422, 'courses.calibration.shadow.errors.invalid'],
    [404, 'courses.calibration.shadow.errors.notFound'],
    [500, 'courses.calibration.errors.generic'],
  ])('explainsAFailed%sStart', (status, key) => {
    render();
    start.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status })));

    page.start();

    expect(page.startError()).toBe(key);
    expect(page.starting()).toBe(false);
    // A lost answer may have queued the run.
    expect(runs.reload).toHaveBeenCalled();
  });

  it('namesTheMostDivergentCasesByTheirPlaceNeverByTheirSourceReference', () => {
    const host = render([
      run('a', 'COMPLETED', {
        summary: {
          ...SUMMARY,
          most_divergent: [
            {
              source_ref: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
              baseline_final: 70,
              candidate_final: 58,
              delta: -12,
            },
          ],
        },
      }),
    ]);

    expect(host.querySelector('.deltas')?.textContent).toContain(
      'courses.calibration.shadow.delta',
    );
    expect(host.textContent).not.toContain('3fa85f64');
  });

  it('showsTheSummaryOfAFinishedRun', () => {
    const host = render([run('a', 'COMPLETED', { summary: SUMMARY })]);

    expect(host.textContent).toContain('courses.calibration.shadow.recommendation');
    expect(host.textContent).toContain('courses.calibration.shadow.summary.vsHuman');
    expect(page.percent(0.5)).toContain('50');
    expect(page.score(null)).toBe('—');
    expect(page.rubricName('r2')).toBe('courses.calibration.start.versionOption');
    expect(page.rubricName('unknown-id')).toBe('courses.calibration.shadow.unknownRubric');
  });

  it('showsWhyARunFailed', () => {
    const host = render([run('a', 'FAILED', { failure_code: 'UNSUPPORTED_MODULAR_RUBRIC' })]);

    expect(host.textContent).toContain('courses.calibration.shadow.failed');
    expect(page.tone('FAILED')).toBe('danger');
  });

  it('followsTheListWhileARunIsQueuedOrRunning', () => {
    vi.useFakeTimers();
    render([run('a', 'RUNNING'), run('bb', 'COMPLETED')]);
    TestBed.tick();

    expect(page.anyRunning()).toBe(true);
    expect(page.sortedRuns()[0].id).toBe('bb');
    vi.advanceTimersByTime(POLL_FAST_MS);
    expect(runs.reload).toHaveBeenCalled();
  });

  it('stopsFollowingAfterAFailureThatAskingAgainWillNotFix', () => {
    vi.useFakeTimers();
    render([run('a', 'RUNNING')]);
    runs.error.set(new HttpErrorResponse({ status: 403 }));
    TestBed.tick();

    vi.advanceTimersByTime(POLL_FAST_MS * 2);

    expect(runs.reload).not.toHaveBeenCalled();
  });

  it('aReadOnlyTeacherOnlySeesTheList', () => {
    const host = render([], { canWrite: false });

    expect(host.textContent).not.toContain('courses.calibration.shadow.startTitle');
    expect(host.textContent).toContain('courses.calibration.shadow.empty');
  });

  it('retryReloadsEverything', () => {
    render();

    page.retry();

    expect(runs.reload).toHaveBeenCalled();
    expect(active.reload).toHaveBeenCalled();
  });
});
