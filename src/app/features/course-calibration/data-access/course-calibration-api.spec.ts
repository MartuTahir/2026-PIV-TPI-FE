import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EMPTY, Observable, of, throwError } from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import {
  anchorsComplete,
  calibrationErrorCode,
  caseDimensionKeys,
  DIMENSIONS,
  GoldenSetCaseInput,
  isFinalRun,
  RubricAnchor,
  meetsPar14,
  scoresComplete,
  weightBalance,
} from './calibration.models';
import {
  ChallengeCalibrationService,
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  CourseEvaluationStatusService,
  CourseGoldenSetImportsService,
  CourseRubricsService,
  IdempotencyKeys,
  QUIET_WIRE,
} from './course-calibration-api';

const COURSE = 'c1';
const CASE: GoldenSetCaseInput = {
  transcript: [{ role: 'STUDENT', content: '¿Cómo corto la recursión?', position: 0 }],
  challengeContext: { externalChallengeId: 'd-1', statement: 'Recursión' },
  metadata: { source: 'real' },
  reference_scores: { AUTONOMY: 80, CLARITY: 70, PROGRESSION: 75, COMPLIANCE: 90, EFFICIENCY: 60 },
  score_justifications: { AUTONOMY: 'resolvió solo' },
};

describe('IdempotencyKeys.send', () => {
  const sent = (keys: IdempotencyKeys, result: Observable<unknown>): string => {
    let used = '';
    keys
      .send('publish|gs1', key => {
        used = key;
        return result;
      })
      .subscribe({ error: () => undefined });
    return used;
  };

  it('keeps the key after a lost answer and drops it after a success', () => {
    const keys = new IdempotencyKeys();
    const first = sent(
      keys,
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );
    expect(sent(keys, of(undefined))).toBe(first);
    expect(sent(keys, of(undefined))).not.toBe(first);
  });

  it('a request that completes without a value also ends the intent', () => {
    const keys = new IdempotencyKeys();
    const first = sent(keys, EMPTY);
    expect(sent(keys, EMPTY)).not.toBe(first);
  });
});

describe('course calibration rules', () => {
  it('PAR-14 needs a final MAE up to 5 and no individual error above 10', () => {
    expect(meetsPar14({ mae_final: 5, max_individual_error: 10 })).toBe(true);
    expect(meetsPar14({ mae_final: 5.1, max_individual_error: 3 })).toBe(false);
    expect(meetsPar14({ mae_final: 2, max_individual_error: 11 })).toBe(false);
    expect(meetsPar14({})).toBe(false);
  });

  it('weights report what is missing or left over instead of completing it', () => {
    const five = (weights: number[]): { weight: number }[] => weights.map(weight => ({ weight }));

    expect(weightBalance(five([20, 20, 20, 20, 15]))).toEqual({
      total: 95,
      missing: 5,
      valid: false,
    });
    expect(weightBalance(five([30, 20, 20, 20, 15]))).toEqual({
      total: 105,
      missing: -5,
      valid: false,
    });
    expect(weightBalance(five([20, 20, 20, 20, 20])).valid).toBe(true);
    expect(weightBalance(five([0, 25, 25, 25, 25])).valid).toBe(false);
  });

  it('anchors need the three levels with strictly increasing reference scores', () => {
    const level = (score: number): RubricAnchor => ({
      behavior: 'b',
      reference_score: score,
      example: null,
    });

    expect(anchorsComplete({ low: level(20), medium: level(50), high: level(90) })).toBe(true);
    expect(anchorsComplete({ low: level(50), medium: level(50), high: level(90) })).toBe(false);
    expect(anchorsComplete({ low: level(20), medium: null, high: level(90) })).toBe(false);
  });

  it('a case needs an integer 0 to 100 in every dimension', () => {
    expect(scoresComplete(CASE.reference_scores)).toBe(true);
    expect(scoresComplete({ ...CASE.reference_scores, CLARITY: 101 })).toBe(false);
    expect(scoresComplete({ AUTONOMY: 80 })).toBe(false);
  });

  it('a case of a Golden Set derived for a pack needs a score for each pack key', () => {
    expect(scoresComplete({ AUTONOMY: 80, TESTING: 70 }, ['AUTONOMY', 'TESTING'])).toBe(true);
    expect(scoresComplete(CASE.reference_scores, ['AUTONOMY', 'TESTING'])).toBe(false);
  });

  it('the dimensions of a case are the prepared pack keys, else the five institutional ones', () => {
    expect(
      caseDimensionKeys({ prepared_dimension_keys: ['TESTING', ' ', 'TESTING', 'NAMING'] }),
    ).toEqual(['TESTING', 'NAMING']);
    expect(caseDimensionKeys({ prepared_dimension_keys: [] })).toEqual(DIMENSIONS);
    expect(caseDimensionKeys({ prepared_dimension_keys: null })).toEqual(DIMENSIONS);
    expect(caseDimensionKeys(undefined)).toEqual(DIMENSIONS);
  });

  it('decides by the stable code and ignores unknown ones', () => {
    const failure = (code: string): HttpErrorResponse =>
      new HttpErrorResponse({ status: 409, error: { code, detail: 'texto' } });

    expect(calibrationErrorCode(failure('CALIBRATION_REBASE_REQUIRED'))).toBe(
      'CALIBRATION_REBASE_REQUIRED',
    );
    expect(calibrationErrorCode(failure('OTRO'))).toBeNull();
    expect(calibrationErrorCode(new Error('x'))).toBeNull();
    expect(isFinalRun('RUNNING')).toBe(false);
    expect(isFinalRun('EXPIRED')).toBe(true);
  });
});

describe('course calibration services (wire contract)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('saves a rubric draft with If-Match and keeps the dimension keys as the backend names them', () => {
    TestBed.inject(CourseRubricsService)
      .save(COURSE, 'r1', 4, {
        name: 'Rúbrica',
        dimensions: [
          { key: 'AUTONOMY', label: 'Autonomía', criterion: null, anchors: null, weight: 20 },
        ],
      })
      .subscribe();

    const request = http.expectOne('/api/llm/courses/c1/rubrics/r1');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.headers.get('If-Match')).toBe('4');
    // The editor explains a failed save on the page.
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    const body = request.request.body as { dimensions: { key: string }[] };
    expect(body.dimensions[0].key).toBe('AUTONOMY');
    request.flush({});
  });

  it('creates a rubric from a template in snake_case', () => {
    TestBed.inject(CourseRubricsService).createFromTemplate(COURSE, 't1', 'Mi rúbrica').subscribe();

    const request = http.expectOne('/api/llm/courses/c1/rubrics');
    expect(request.request.body).toEqual({ template_version_id: 't1', name: 'Mi rúbrica' });
    request.flush({});
  });

  it('publishes a rubric without the global toast: the editor explains it', () => {
    TestBed.inject(CourseRubricsService).publish(COURSE, 'r1').subscribe();

    const request = http.expectOne('/api/llm/courses/c1/rubrics/r1/publish');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.headers.has('Idempotency-Key')).toBe(true);
    request.flush(null);
  });

  it('creates a rubric and its next version without the global toast: the screens explain it', () => {
    const service = TestBed.inject(CourseRubricsService);
    service.createFromTemplate(COURSE, 't1', 'Mi rúbrica').subscribe();
    service.nextVersion(COURSE, 'r1').subscribe();

    const create = http.expectOne('/api/llm/courses/c1/rubrics');
    const next = http.expectOne('/api/llm/courses/c1/rubrics/r1/next-version');
    expect(create.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(next.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(next.request.headers.has('Idempotency-Key')).toBe(true);
    create.flush({});
    next.flush({});
  });

  it('adds a case without the global toast: the case page explains a failed save', () => {
    TestBed.inject(CourseGoldenSetsService).addCase(COURSE, 'g1', CASE).subscribe();

    const request = http.expectOne('/api/llm/courses/c1/golden-sets/g1/cases');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.headers.has('Idempotency-Key')).toBe(true);
    request.flush({});
  });

  it('sends a case untouched: challengeContext in camelCase and the scores keyed by dimension', () => {
    TestBed.inject(CourseGoldenSetsService).updateCase(COURSE, 'g1', 'case-1', CASE).subscribe();

    const request = http.expectOne('/api/llm/courses/c1/golden-sets/g1/cases/case-1');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(CASE);
    request.flush({});
  });

  it('removes a case, copies a base and publishes with an idempotency key', () => {
    const service = TestBed.inject(CourseGoldenSetsService);
    service.deleteCase(COURSE, 'g1', 'case-1').subscribe();
    service.copyFromBase(COURSE, 'base-1').subscribe();
    service.publish(COURSE, 'g1').subscribe();

    expect(http.expectOne('/api/llm/courses/c1/golden-sets/g1/cases/case-1').request.method).toBe(
      'DELETE',
    );
    const copy = http.expectOne('/api/llm/courses/c1/golden-sets/copy-from-base/base-1');
    const publish = http.expectOne('/api/llm/courses/c1/golden-sets/g1/publish');
    expect(copy.request.headers.has('Idempotency-Key')).toBe(true);
    expect(publish.request.headers.has('Idempotency-Key')).toBe(true);
    copy.flush({});
    publish.flush(null);
  });

  it('writes the course Golden Sets without the global toast: the screens explain it', () => {
    const service = TestBed.inject(CourseGoldenSetsService);
    service.create(COURSE, 'Banco').subscribe();
    service.copyFromBase(COURSE, 'base-1').subscribe();
    service.nextVersion(COURSE, 'g1').subscribe();
    service.remove(COURSE, 'g2').subscribe();

    for (const url of [
      '/api/llm/courses/c1/golden-sets',
      '/api/llm/courses/c1/golden-sets/copy-from-base/base-1',
      '/api/llm/courses/c1/golden-sets/g1/next-version',
      '/api/llm/courses/c1/golden-sets/g2',
    ]) {
      const request = http.expectOne(url);
      expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      request.flush(null);
    }
  });

  it('reads and writes the corrections flow without the global toast: the run page explains it', () => {
    const service = TestBed.inject(CourseGoldenSetsService);
    service.detail(COURSE, 'g1').subscribe();
    service.updateCase(COURSE, 'g2', 'case-1', CASE).subscribe();
    service.publish(COURSE, 'g2').subscribe();

    for (const url of [
      '/api/llm/courses/c1/golden-sets/g1',
      '/api/llm/courses/c1/golden-sets/g2/cases/case-1',
      '/api/llm/courses/c1/golden-sets/g2/publish',
    ]) {
      const request = http.expectOne(url);
      expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      request.flush(null);
    }
  });

  it('removes a case and imports cases without the global toast: the editor explains it', () => {
    TestBed.inject(CourseGoldenSetsService).deleteCase(COURSE, 'g1', 'case-1').subscribe();
    const imports = TestBed.inject(CourseGoldenSetImportsService);
    imports.create(COURSE, 'g1', 'JSON', []).subscribe();
    imports.validate(COURSE, 'b1').subscribe();
    imports.commit(COURSE, 'b1').subscribe();

    for (const url of [
      '/api/llm/courses/c1/golden-sets/g1/cases/case-1',
      '/api/llm/courses/c1/golden-set-imports',
      '/api/llm/courses/c1/golden-set-imports/b1/validate',
      '/api/llm/courses/c1/golden-set-imports/b1/commit',
    ]) {
      const request = http.expectOne(url);
      expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      request.flush(null);
    }
  });

  it('reads the assignments and the pending evaluations without the global toast', () => {
    const status = TestBed.inject(CourseEvaluationStatusService);
    TestBed.runInInjectionContext(() => {
      status.assignmentsResource(() => COURSE);
      status.pendingResource(() => COURSE);
    });
    TestBed.tick();

    for (const url of [
      '/api/llm/courses/c1/challenge-calibration-assignments',
      '/api/llm/courses/c1/pending-evaluations',
    ]) {
      const request = http.expectOne(url);
      expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      request.flush({ items: [] });
    }
  });

  it('starts a calibration with a fresh key per action and activates with the preview token', () => {
    const service = TestBed.inject(CourseCalibrationRunsService);
    service.start(COURSE, 'r1', 'g1').subscribe();
    service.start(COURSE, 'r1', 'g1').subscribe();
    service.activate(COURSE, 'run-1', 'token', ['d-1']).subscribe();

    const starts = http.match('/api/llm/courses/c1/calibrations');
    expect(starts.map(request => request.request.body as unknown)).toEqual([
      { rubric_version_id: 'r1', golden_set_version_id: 'g1' },
      { rubric_version_id: 'r1', golden_set_version_id: 'g1' },
    ]);
    expect(starts[0].request.headers.get('Idempotency-Key')).not.toBe(
      starts[1].request.headers.get('Idempotency-Key'),
    );
    const activate = http.expectOne('/api/llm/courses/c1/calibrations/run-1/activate');
    expect(activate.request.body).toEqual({ preview_token: 'token', challenge_ids: ['d-1'] });
    starts.forEach(request => request.flush({}));
    activate.flush({});
  });

  it('reads without the global toast only when the screen asks for the quiet wire', () => {
    const runs = TestBed.inject(CourseCalibrationRunsService);
    const ids = { courseId: COURSE, versionId: 'v1' };
    TestBed.runInInjectionContext(() => {
      runs.groupsResource(() => COURSE, QUIET_WIRE);
      runs.activeResource(() => COURSE);
      TestBed.inject(CourseRubricsService).rubricResource(() => ids, QUIET_WIRE);
      TestBed.inject(CourseGoldenSetsService).detailResource(() => ids, QUIET_WIRE);
    });
    TestBed.tick();

    for (const url of ['/api/llm/courses/c1/rubrics/v1', '/api/llm/courses/c1/golden-sets/v1']) {
      const read = http.expectOne(url);
      expect(read.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      read.flush({});
    }

    const groups = http.expectOne('/api/llm/courses/c1/calibrations/stability-groups');
    const active = http.expectOne('/api/llm/courses/c1/active-calibration');
    expect(groups.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(active.request.context.get(SKIP_ERROR_TOAST)).toBe(false);
    groups.flush({ items: [] });
    active.flush({});
  });

  it('passes page coordinates and an optional run filter to the grouped history', async () => {
    const runs = TestBed.inject(CourseCalibrationRunsService);
    const page = TestBed.runInInjectionContext(() =>
      runs.pagedGroupsResource(() => ({ courseId: COURSE, page: 2, size: 10, runId: 'run-1' })),
    );
    TestBed.tick();

    const request = http.expectOne(
      req => req.url === '/api/llm/courses/c1/calibrations/stability-groups/page',
    );
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('size')).toBe('10');
    expect(request.request.params.get('run_id')).toBe('run-1');
    request.flush({ items: [], page: 2, size: 10, total: 1, has_running: true });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(page.value()?.total).toBe(1);
    expect(page.value()?.has_running).toBe(true);
  });

  it('starts a calibration without the global toast: the tab explains its own failures', () => {
    TestBed.inject(CourseCalibrationRunsService).start(COURSE, 'r1', 'g1').subscribe();

    const request = http.expectOne('/api/llm/courses/c1/calibrations');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({});
  });

  it('starts a calibration with the chosen model as deployment_id and the given key', () => {
    TestBed.inject(CourseCalibrationRunsService)
      .start(COURSE, 'r1', 'g1', 'key-1', 'd2')
      .subscribe();

    const request = http.expectOne('/api/llm/courses/c1/calibrations');
    expect(request.request.body).toEqual({
      rubric_version_id: 'r1',
      golden_set_version_id: 'g1',
      deployment_id: 'd2',
    });
    expect(request.request.headers.get('Idempotency-Key')).toBe('key-1');
    request.flush({});
  });

  it('starts a calibration paid by the teacher key: funding, personal model and the terms version', () => {
    TestBed.inject(CourseCalibrationRunsService)
      .start(COURSE, 'r1', 'g1', 'key-1', 'pk1', {
        personalDeploymentId: 'pk1',
        acceptTermsVersion: 'v3',
      })
      .subscribe();

    const request = http.expectOne('/api/llm/courses/c1/calibrations');
    expect(request.request.body).toEqual({
      rubric_version_id: 'r1',
      golden_set_version_id: 'g1',
      funding: 'TEACHER_KEY',
      personal_deployment_id: 'pk1',
      accept_terms_version: 'v3',
    });
    expect(request.request.headers.get('Idempotency-Key')).toBe('key-1');
    request.flush({});
  });

  it('activates a calibration without the global toast: the tab explains its own failures', () => {
    TestBed.inject(CourseCalibrationRunsService).activate(COURSE, 'run-1', 'token', []).subscribe();

    const request = http.expectOne('/api/llm/courses/c1/calibrations/run-1/activate');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({});
  });

  it('asks for the activation preview without the global toast: the tab explains its failures', () => {
    TestBed.inject(CourseCalibrationRunsService).preview(COURSE, 'run-1').subscribe();

    const request = http.expectOne('/api/llm/courses/c1/calibrations/run-1/activate-preview');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({});
  });

  it('drives a challenge calibration without the global toast: the panel explains each failure', () => {
    const service = TestBed.inject(ChallengeCalibrationService);
    service.createDraft(COURSE, 'd-1', 'run-1').subscribe();
    service.useGoldenSet(COURSE, 'd-1', 'g1').subscribe();
    service.rebase(COURSE, 'd-1', 'run-2', 3).subscribe();
    service.start(COURSE, 'd-1').subscribe();
    service.activate(COURSE, 'd-1', 'run-3').subscribe();
    service.inherit(COURSE, 'd-1').subscribe();
    TestBed.runInInjectionContext(() => {
      service.governingResource(() => ({ courseId: COURSE, challengeId: 'd-1' }));
      service.draftResource(() => ({ courseId: COURSE, challengeId: 'd-1' }));
    });
    TestBed.tick();

    const requests = http.match(request => request.url.includes('/challenge-calibrations'));
    expect(requests.length).toBe(8);
    for (const request of requests) {
      expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      request.flush({});
    }
  });

  it('drives a challenge calibration on its own resource', () => {
    const service = TestBed.inject(ChallengeCalibrationService);
    service.createDraft(COURSE, 'd-1', 'run-1').subscribe();
    service.useGoldenSet(COURSE, 'd-1', 'g1').subscribe();
    service.rebase(COURSE, 'd-1', 'run-2', 3).subscribe();
    service.inherit(COURSE, 'd-1').subscribe();

    expect(http.expectOne('/api/llm/courses/c1/challenge-calibrations').request.body).toEqual({
      challenge_id: 'd-1',
      baseline_run_id: 'run-1',
    });
    expect(
      http.expectOne('/api/llm/courses/c1/challenge-calibrations/d-1/draft').request.body,
    ).toEqual({
      golden_set_version_id: 'g1',
    });
    expect(
      http.expectOne('/api/llm/courses/c1/challenge-calibrations/d-1/rebase').request.body,
    ).toEqual({
      baseline_run_id: 'run-2',
      expected_revision: 3,
    });
    expect(
      http.expectOne('/api/llm/courses/c1/challenge-calibrations/d-1/activation').request.method,
    ).toBe('DELETE');
  });
});
