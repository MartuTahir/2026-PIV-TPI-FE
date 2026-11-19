import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { GenericConfirmModal } from '@2026-p4-fe/ui';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CalibrationModelsService } from '../../data-access/calibration-models';
import {
  CalibrationRun,
  GoldenSetDetail,
  GoldenSetVersion,
  Page,
  RubricVersion,
  RunMetrics,
} from '../../data-access/calibration.models';
import {
  ChallengeCalibrationService,
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  CourseRubricsService,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';
import {
  CorrectionDraftLeftError,
  GoldenSetCorrectionService,
  PublishUnconfirmedError,
} from '../../data-access/golden-set-correction';
import { CalibrationRunPageComponent } from './calibration-run-page.component';

const FINISHED: CalibrationRun = {
  id: 'run-1',
  course_id: 'c1',
  state: 'FAILED',
  rubric_version_id: 'r1',
  golden_set_version_id: 'gs1',
  model_deployment_id: 'd1',
  mae_final: 6,
  max_individual_error: 14,
  created_at: '2026-10-18T10:00:00Z',
  finished_at: '2026-10-18T10:05:00Z',
};

const METRICS: RunMetrics = {
  run_id: 'run-1',
  metrics: [
    {
      run_id: 'run-1',
      case_id: 'a1',
      dimension: 'autonomy',
      human_score: 80,
      model_score: 66,
      absolute_error: 14,
      threshold: 10,
    },
    {
      run_id: 'run-1',
      case_id: 'a1',
      subcriterion_id: 'custom-x',
      human_score: 50,
      model_score: 52,
      absolute_error: 2,
      threshold: 10,
    },
  ],
};

const GOLDEN: GoldenSetDetail = {
  id: 'gs1',
  family_id: 'f1',
  name: 'Casos',
  version: 1,
  state: 'PUBLISHED',
  cases: [
    {
      id: 'a1',
      order: 2,
      transcript: [{ role: 'STUDENT', content: 'No sé por dónde empezar', position: 0 }],
      reference_scores: { AUTONOMY: 80 },
    },
  ],
};

const RUBRIC: RubricVersion = {
  id: 'r1',
  family_id: 'rf',
  version: 1,
  name: 'Rúbrica',
  state: 'PUBLISHED',
  revision: 1,
  dimensions: [
    {
      key: 'AUTONOMY',
      label: null,
      criterion: null,
      weight: 20,
      anchors: {
        low: { behavior: 'Pide la solución', reference_score: 20, example: null },
        medium: { behavior: 'Pide pistas', reference_score: 60, example: null },
        high: { behavior: 'Resuelve solo', reference_score: 90, example: null },
      },
    },
  ],
};

const LATEST: GoldenSetVersion = {
  id: 'gs1',
  family_id: 'f1',
  name: 'Casos',
  version: 1,
  state: 'PUBLISHED',
};

describe('CalibrationRunPageComponent', () => {
  let fixture: ComponentFixture<CalibrationRunPageComponent>;
  let versions: GoldenSetVersion[];
  let versionsResource: FakeResource<Page<GoldenSetVersion> | undefined>;
  let page: CalibrationRunPageComponent;
  let runResource: FakeResource<CalibrationRun | undefined>;
  let corrections: { publishCorrections: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn> };
  let start: ReturnType<typeof vi.fn>;
  let readOptions: { run?: unknown; metrics?: unknown };
  let modelsResource: FakeResource<
    { default_deployment_id: string | null; items: { id: string }[] } | undefined
  >;

  beforeEach(() => {
    versions = [LATEST];
  });

  function render(run: CalibrationRun | undefined, canWrite = true): HTMLElement {
    runResource = fakeResource<CalibrationRun | undefined>(run);
    versionsResource = fakeResource<Page<GoldenSetVersion> | undefined>({ items: versions });
    corrections = {
      publishCorrections: vi.fn(() =>
        of({ id: 'gs2', family_id: 'f1', name: 'Casos', version: 2, state: 'DRAFT' }),
      ),
    };
    toast = { success: vi.fn(), warning: vi.fn() };
    start = vi.fn(() => of({ ...FINISHED, id: 'run-2', state: 'QUEUED' }));
    readOptions = {};
    modelsResource = fakeResource({ default_deployment_id: 'd1', items: [{ id: 'd1' }] });
    TestBed.configureTestingModule({
      imports: [CalibrationRunPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        {
          provide: ChallengeCalibrationService,
          useValue: {
            runResource: (
              _ids: unknown,
              options?: unknown,
            ): FakeResource<CalibrationRun | undefined> => {
              readOptions.run = options;
              return runResource;
            },
          },
        },
        {
          provide: CourseCalibrationRunsService,
          useValue: {
            metricsResource: (
              _ids: unknown,
              options?: unknown,
            ): FakeResource<RunMetrics | undefined> => {
              readOptions.metrics = options;
              return fakeResource<RunMetrics | undefined>(METRICS);
            },
            start,
          },
        },
        {
          provide: CourseGoldenSetsService,
          useValue: {
            detailResource: (): FakeResource<GoldenSetDetail | undefined> =>
              fakeResource<GoldenSetDetail | undefined>(GOLDEN),
            goldenSetsResource: (): FakeResource<Page<GoldenSetVersion> | undefined> =>
              versionsResource,
          },
        },
        {
          provide: CourseRubricsService,
          useValue: {
            rubricResource: (): FakeResource<RubricVersion | undefined> =>
              fakeResource<RubricVersion | undefined>(RUBRIC),
          },
        },
        { provide: CalibrationModelsService, useValue: { modelsResource: () => modelsResource } },
        { provide: GoldenSetCorrectionService, useValue: corrections },
        { provide: ToastService, useValue: toast },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), canWrite: signal(canWrite) },
        },
      ],
    });
    fixture = TestBed.createComponent(CalibrationRunPageComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('runId', 'run-1');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => vi.useRealTimers());

  it('reads the run and its metrics without the global toast: the page explains a failure', () => {
    render(FINISHED);

    expect(readOptions.run).toBe(QUIET_WIRE);
    expect(readOptions.metrics).toBe(QUIET_WIRE);
  });

  it('shows a finished run with its PAR-14 numbers and why it failed', () => {
    const element = render(FINISHED);

    expect(page.progressValue()).toBe(100);
    expect(page.maeOk()).toBe(false);
    expect(page.errorOk()).toBe(false);
    expect(element.textContent).toContain('courses.calibration.run.outOfTolerance');
  });

  it('numbers the cases as the Golden Set orders them and only offers review on dimensions', () => {
    render(FINISHED);

    const [dimension, custom] = page.metricRows();
    expect(dimension['case']).toBe(3);
    expect(page.reviewable(dimension)).toBe(true);
    expect(page.reviewable(custom)).toBe(false);
    expect(page.metricColumns().some(column => column.key === 'review')).toBe(true);
  });

  it('says a case has no number when the Golden Set no longer lists it, never its id', () => {
    render(FINISHED);
    (page.goldenSet as unknown as FakeResource<GoldenSetDetail | undefined>).value.set({
      ...GOLDEN,
      cases: [],
    });

    expect(page.metricRows()[0]['case']).toBe('courses.calibration.runDetail.caseWithoutOrder');
    expect(String(page.metricRows()[0]['case'])).not.toContain('a1');
  });

  it('does not offer to review scores to a read-only teacher', () => {
    render(FINISHED, false);

    expect(page.canReview()).toBe(false);
    expect(page.metricColumns().some(column => column.key === 'review')).toBe(false);
  });

  it('collects corrections with the case conversation and the anchors, one per cell', () => {
    render(FINISHED);
    const row = page.metricRows()[0];

    page.review(row);
    expect(page.reviewOpen()).toBe(true);
    expect(page.reviewTranscript()).toHaveLength(1);
    expect(page.reviewAnchors()?.high?.reference_score).toBe(90);

    const correction = {
      case_id: 'a1',
      dimension: 'AUTONOMY' as const,
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    };
    page.addCorrection(correction);
    page.review(row);
    page.addCorrection({ ...correction, to: 60 });

    expect(page.pending()).toHaveLength(1);
    expect(page.pending()[0].to).toBe(60);
    page.removeCorrection(page.pending()[0]);
    expect(page.pending()).toHaveLength(0);
  });

  it('publishes the corrections and calibrates again with the new version and the same model', () => {
    render(FINISHED);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.publish();

    expect(corrections.publishCorrections).toHaveBeenCalledWith('c1', 'gs1', expect.any(Array));
    expect(start).toHaveBeenCalledWith('c1', 'r1', 'gs2', expect.any(String), 'd1');
    expect(toast.success).toHaveBeenCalledWith('calibrationFlow.scores.relaunched');
    expect(page.pending()).toHaveLength(0);
    expect(page.publishing()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(
      ['/courses', 'c1', 'ai-consumption', 'calibration', 'launch'],
      { queryParams: { run: 'run-2' } },
    );
  });

  it('never relaunches with another model when the one of the run is no longer offered', () => {
    render(FINISHED);
    modelsResource.value.set({ default_deployment_id: 'd2', items: [{ id: 'd2' }] });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.publish();

    expect(corrections.publishCorrections).toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalledWith(
      'calibrationFlow.scores.relaunchFailed calibrationFlow.history.relaunchModelGone',
    );
    expect(navigate).toHaveBeenCalledWith([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'launch',
    ]);
  });

  it('publishes but does not relaunch when the models could not be read', () => {
    render(FINISHED);
    modelsResource.value.set(undefined);
    modelsResource.error.set(new HttpErrorResponse({ status: 503 }));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.publish();

    expect(page.modelsReady()).toBe(true);
    expect(corrections.publishCorrections).toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalledWith(
      'calibrationFlow.scores.relaunchFailed calibrationFlow.history.relaunchModelsPending',
    );
    expect(navigate).toHaveBeenCalled();
  });

  it('waits for the models before publishing, so a slow read is not told as a failure', () => {
    render(FINISHED);
    modelsResource.value.set(undefined);
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.publish();

    expect(page.modelsReady()).toBe(false);
    expect(corrections.publishCorrections).not.toHaveBeenCalled();
  });

  it('says the corrections were published when the new calibration cannot start', () => {
    render(FINISHED);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    start.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 409 })));
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.publish();

    expect(page.pending()).toHaveLength(0);
    expect(toast.warning).toHaveBeenCalledWith('calibrationFlow.scores.relaunchFailed');
    expect(navigate).toHaveBeenCalledWith([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'launch',
    ]);
  });

  it('keeps the corrections and explains when publishing fails', () => {
    render(FINISHED);
    corrections.publishCorrections.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.publish();

    expect(page.pending()).toHaveLength(1);
    expect(page.publishProblem()).toBe('courses.calibration.runDetail.publishConflict');
    expect(page.publishing()).toBe(false);
  });

  it('says the Golden Set is gone and reads the versions again when publishing answers 404', () => {
    render(FINISHED);
    corrections.publishCorrections.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 404 })),
    );
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.publish();

    expect(page.pending()).toHaveLength(1);
    expect(page.publishProblem()).toBe('courses.calibration.runDetail.publishGone');
    expect(versionsResource.reload).toHaveBeenCalled();
  });

  it('says publishing failed when the failure is not a conflict', () => {
    render(FINISHED);
    corrections.publishCorrections.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.publish();

    expect(page.pending()).toHaveLength(1);
    expect(page.publishProblem()).toBe('courses.calibration.runDetail.publishFailed');
  });

  it('reopens a pending correction with its score and reason, and drops it at the original score', () => {
    render(FINISHED);
    const row = page.metricRows()[0];
    page.review(row);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.review(row);
    expect(page.reviewing()).toEqual(
      expect.objectContaining({
        human_score: 80,
        pending: { to: 65, reason: 'pidió la solución' },
      }),
    );

    page.addCorrection({ case_id: 'a1', dimension: 'AUTONOMY', from: 80, to: 80, reason: '' });
    expect(page.pending()).toHaveLength(0);
  });

  it('says why corrections are not offered when the Golden Set has a newer version', () => {
    versions = [LATEST, { ...LATEST, id: 'gs2', version: 2, state: 'DRAFT' }];
    const element = render(FINISHED);

    expect(page.newerVersion()?.id).toBe('gs2');
    expect(page.canReview()).toBe(false);
    expect(page.metricColumns().some(column => column.key === 'review')).toBe(false);
    expect(element.textContent).toContain('courses.calibration.runDetail.newerDraft');
  });

  it('still offers corrections when the version list could not be read', () => {
    render(FINISHED);
    versionsResource.value.set(undefined);
    versionsResource.error.set(new HttpErrorResponse({ status: 503 }));

    expect(page.canReview()).toBe(true);
  });

  it('does not publish once a newer version shows up', () => {
    render(FINISHED);
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });
    versionsResource.value.set({ items: [LATEST, { ...LATEST, id: 'gs2', version: 2 }] });

    page.publish();

    expect(corrections.publishCorrections).not.toHaveBeenCalled();
  });

  it('ignores newer versions of another Golden Set', () => {
    versions = [LATEST, { ...LATEST, id: 'other', family_id: 'f2', version: 5 }];
    render(FINISHED);

    expect(page.newerVersion()).toBeNull();
    expect(page.canReview()).toBe(true);
  });

  it('names the draft to remove by hand when it could not be rolled back', () => {
    render(FINISHED);
    corrections.publishCorrections.mockReturnValue(
      throwError(
        () =>
          new CorrectionDraftLeftError(new HttpErrorResponse({ status: 500 }), {
            ...LATEST,
            id: 'gs2',
            version: 2,
            state: 'DRAFT',
          }),
      ),
    );
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.publish();

    expect(page.publishProblem()).toBe('courses.calibration.runDetail.publishDraftLeft');
    expect(versionsResource.reload).toHaveBeenCalled();
  });

  it('asks before leaving with corrections not yet published', async () => {
    render(FINISHED);
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    expect(page.canLeave('/courses')).toBe(true);

    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });
    expect(page.canLeave('/courses')).toBe(false);
    expect(page.leaveTarget()).toBe('/courses');

    page.stay();
    expect(page.leaveTarget()).toBeNull();
    expect(navigateByUrl).not.toHaveBeenCalled();

    page.canLeave('/courses');
    page.leave();
    expect(navigateByUrl).toHaveBeenCalledWith('/courses', { replaceUrl: false });
    await Promise.resolve();
  });

  it('leaves through the confirm modal, and staying keeps the held navigation out', async () => {
    render(FINISHED);
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });
    const modal = (): GenericConfirmModal =>
      fixture.debugElement.query(By.directive(GenericConfirmModal))
        .componentInstance as GenericConfirmModal;

    page.canLeave('/courses');
    fixture.detectChanges();
    modal().cancel();
    fixture.detectChanges();
    expect(page.leaveTarget()).toBeNull();
    expect(navigateByUrl).not.toHaveBeenCalled();

    page.canLeave('/courses');
    fixture.detectChanges();
    modal().confirm();

    // Closing the modal must not clear the navigation that confirming resumes.
    expect(navigateByUrl).toHaveBeenCalledWith('/courses', { replaceUrl: false });
    await Promise.resolve();
  });

  it('goes back without adding a history entry when Back started the navigation', async () => {
    render(FINISHED);
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.canLeave('/courses', true);
    page.leave();

    expect(navigateByUrl).toHaveBeenCalledWith('/courses', { replaceUrl: true });
    await Promise.resolve();
  });

  it('says it cannot tell whether the version got published, and reads the versions again', () => {
    render(FINISHED);
    corrections.publishCorrections.mockReturnValue(
      throwError(
        () =>
          new PublishUnconfirmedError(new HttpErrorResponse({ status: 504 }), {
            ...LATEST,
            id: 'gs2',
            version: 2,
            state: 'DRAFT',
          }),
      ),
    );
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.publish();

    expect(page.publishProblem()).toBe('courses.calibration.runDetail.publishUnconfirmed');
    expect(versionsResource.reload).toHaveBeenCalled();
  });

  describe('discarding the pending corrections from the newer-version notice', () => {
    const setUp = (): HTMLElement => {
      const element = render(FINISHED);
      page.review(page.metricRows()[0]);
      page.addCorrection({
        case_id: 'a1',
        dimension: 'AUTONOMY',
        from: 80,
        to: 65,
        reason: 'pidió la solución',
      });
      versionsResource.value.set({ items: [LATEST, { ...LATEST, id: 'gs2', version: 2 }] });
      fixture.detectChanges();
      return element;
    };
    const press = (element: HTMLElement): void => {
      const button = Array.from(
        element.querySelectorAll<HTMLElement>('generic-callout generic-button'),
      ).find(item => item.textContent?.includes('courses.calibration.runDetail.discardPending'));
      button!.click();
      fixture.detectChanges();
    };
    const discardModal = (): GenericConfirmModal =>
      fixture.debugElement.queryAll(By.directive(GenericConfirmModal))[1]
        .componentInstance as GenericConfirmModal;

    it('asks first and drops the corrections only on confirm', () => {
      const element = setUp();

      press(element);
      expect(page.pending()).toHaveLength(1);
      expect(discardModal().open()).toBe(true);
      expect(discardModal().destructive()).toBe(true);

      discardModal().confirm();
      fixture.detectChanges();

      expect(page.pending()).toHaveLength(0);
    });

    it('names the button in the singular when only one correction is pending', () => {
      const element = setUp();

      const labels = Array.from(
        element.querySelectorAll<HTMLElement>('generic-callout generic-button'),
      ).map(item => item.textContent ?? '');

      expect(labels.some(text => text.includes('runDetail.discardPendingOne'))).toBe(true);
    });

    it('asks in the singular when only one correction is pending', () => {
      const element = setUp();

      press(element);

      expect(discardModal().message()).toContain('discardConfirm.bodyOne');
    });

    it('asks in the plural when several corrections are pending', () => {
      const element = render(FINISHED);
      for (const caseId of ['a1', 'a2']) {
        page.review(page.metricRows()[0]);
        page.addCorrection({
          case_id: caseId,
          dimension: 'AUTONOMY',
          from: 80,
          to: 65,
          reason: 'pidió la solución',
        });
      }
      versionsResource.value.set({ items: [LATEST, { ...LATEST, id: 'gs2', version: 2 }] });
      fixture.detectChanges();
      expect(page.pending()).toHaveLength(2);

      press(element);

      expect(discardModal().message()).toContain('discardConfirm.body');
      expect(discardModal().message()).not.toContain('bodyOne');
    });

    it('keeps the corrections when the discard is cancelled', () => {
      const element = setUp();

      press(element);
      discardModal().cancel();
      fixture.detectChanges();

      expect(page.pending()).toHaveLength(1);
      expect(discardModal().open()).toBe(false);
    });
  });

  it('reads the versions again after a conflict, and lets the corrections be discarded', () => {
    render(FINISHED);
    corrections.publishCorrections.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });

    page.publish();
    expect(versionsResource.reload).toHaveBeenCalled();

    page.discardPending();
    expect(page.pending()).toHaveLength(0);
    expect(page.publishProblem()).toBeNull();
    expect(page.canLeave('/courses')).toBe(true);
  });

  it('asks the browser before closing the tab with corrections not yet published', () => {
    render(FINISHED);
    const quiet = new Event('beforeunload', { cancelable: true });
    page.onBeforeUnload(quiet);
    expect(quiet.defaultPrevented).toBe(false);

    page.review(page.metricRows()[0]);
    page.addCorrection({
      case_id: 'a1',
      dimension: 'AUTONOMY',
      from: 80,
      to: 65,
      reason: 'pidió la solución',
    });
    const held = new Event('beforeunload', { cancelable: true });
    page.onBeforeUnload(held);
    expect(held.defaultPrevented).toBe(true);
  });

  it('checks the run again while it runs', () => {
    vi.useFakeTimers();
    render({ ...FINISHED, state: 'RUNNING', progress: 40, mae_final: undefined });

    expect(page.progressValue()).toBe(40);
    expect(page.hasNumbers()).toBe(false);
    vi.advanceTimersByTime(3_000);
    expect(runResource.reload).toHaveBeenCalled();
  });

  it('does not show a run that ended before it was evaluated as complete', () => {
    render({
      ...FINISHED,
      state: 'EXPIRED',
      mae_final: undefined,
      max_individual_error: undefined,
    });

    expect(page.progressValue()).toBe(0);
  });

  it('stops checking after a failure that asking again will not fix', () => {
    vi.useFakeTimers();
    render({ ...FINISHED, state: 'QUEUED', mae_final: undefined });
    runResource.error.set(new HttpErrorResponse({ status: 404 }));
    fixture.detectChanges();

    vi.advanceTimersByTime(30_000);
    expect(runResource.reload).not.toHaveBeenCalled();
  });

  it('offers to retry when the run could not be loaded', () => {
    const element = render(undefined);
    runResource.error.set(new HttpErrorResponse({ status: 403 }));
    fixture.detectChanges();

    expect(element.textContent).toContain('courses.calibration.runDetail.loadError');
  });
});
