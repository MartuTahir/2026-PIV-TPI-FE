import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import {
  CourseRubricPacksService,
  CourseShadowRunsService,
  EvaluationPresetsService,
  EvaluatorSkillCatalogService,
} from './catalogs-api';
import { isShadowFinished, PackDimension, PresetDetail, presetDimensions } from './catalogs.models';

const DIMENSION: PackDimension = {
  key: 'aislamiento',
  label: 'Aislamiento',
  criterion: 'Reduce el problema',
  anchors: {
    low: { behavior: 'b', reference_score: 30, example: 'e' },
    medium: { behavior: 'b', reference_score: 60, example: 'e' },
    high: { behavior: 'b', reference_score: 90, example: 'e' },
  },
  weight: 100,
};

describe('catalog rules', () => {
  it('orders the preset dimensions as the snapshot displays them', () => {
    const detail = {
      rubric_snapshot: {
        dimensions: [{ key: 'b', display_order: 1 }, { key: 'a', display_order: 0 }, { key: 'c' }],
      },
    } as PresetDetail;

    expect(presetDimensions(detail).map(item => item.key)).toEqual(['a', 'c', 'b']);
    expect(presetDimensions({} as PresetDetail)).toEqual([]);
  });

  it('a shadow run is finished once it completed or failed', () => {
    expect(isShadowFinished('COMPLETED')).toBe(true);
    expect(isShadowFinished('FAILED')).toBe(true);
    expect(isShadowFinished('RUNNING')).toBe(false);
    expect(isShadowFinished('QUEUED')).toBe(false);
  });
});

describe('calibration catalog services (wire contract)', () => {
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

  /** Runs the pending resource requests. */
  function flushResources(): void {
    TestBed.inject(ApplicationRef).tick();
    TestBed.tick();
  }

  it('reads the skill catalog, filtered by a tag only when there is one', () => {
    const service = TestBed.inject(EvaluatorSkillCatalogService);
    const injector = TestBed.inject(Injector);
    runInInjectionContext(injector, () => service.catalogResource(() => ' '));
    runInInjectionContext(injector, () => service.catalogResource(() => 'programacion'));
    flushResources();

    const requests = http.match(req => req.url === '/api/llm/evaluator-skills');
    expect(requests.map(req => req.request.params.get('tag'))).toEqual([null, 'programacion']);
    expect(requests[0].request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    requests.forEach(req => req.flush([]));
  });

  it('pages the presets with the course and leaves out an empty search', () => {
    const service = TestBed.inject(EvaluationPresetsService);
    runInInjectionContext(TestBed.inject(Injector), () =>
      service.presetsResource(() => ({ courseId: 'c1', q: ' ', page: 2, size: 10 })),
    );
    flushResources();

    const request = http.expectOne(req => req.url === '/api/llm/evaluation-presets');
    expect(request.request.params.get('course_id')).toBe('c1');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('size')).toBe('10');
    expect(request.request.params.has('q')).toBe(false);
    request.flush({ items: [], total: 0, page: 2, size: 10 });
  });

  it('clones a preset into the course with an Idempotency-Key and no global toast', () => {
    TestBed.inject(EvaluationPresetsService).cloneToCourse('p 1', 'c1', 'key-1').subscribe();

    const request = http.expectOne('/api/llm/evaluation-presets/p%201/clone-to-course/c1');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('key-1');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({});
  });

  it('drives a rubric pack: create, save with If-Match, publish, derive, next and retire', () => {
    const packs = TestBed.inject(CourseRubricPacksService);
    const input = { name: 'Pack', dimensions: [DIMENSION] };
    packs.create('c1', input).subscribe();
    packs.save('c1', 'p1', 7, input).subscribe();
    packs.publish('c1', 'p1', 'g1').subscribe();
    packs.deriveGoldenSet('c1', 'p1', 'g1').subscribe();
    packs.nextVersion('c1', 'p1').subscribe();
    packs.remove('c1', 'p1').subscribe();

    const base = '/api/llm/courses/c1/rubric-packs';
    const create = http.expectOne(req => req.url === base && req.method === 'POST');
    // The dimension keys and anchors keep the backend's casing.
    expect(create.request.body).toEqual(input);
    const save = http.expectOne(req => req.url === `${base}/p1` && req.method === 'PATCH');
    expect(save.request.headers.get('If-Match')).toBe('7');
    expect(http.expectOne(`${base}/p1/publish`).request.body).toEqual({
      golden_set_version_id: 'g1',
    });
    expect(http.expectOne(`${base}/p1/derive-golden-set`).request.body).toEqual({
      golden_set_version_id: 'g1',
    });
    expect(http.expectOne(`${base}/p1/next-version`).request.method).toBe('POST');
    expect(
      http.expectOne(req => req.url === `${base}/p1` && req.method === 'DELETE').request.method,
    ).toBe('DELETE');
  });

  it('reads the packs of the course and one pack, idle without a course', () => {
    const packs = TestBed.inject(CourseRubricPacksService);
    const injector = TestBed.inject(Injector);
    runInInjectionContext(injector, () => packs.packsResource(() => 'c1'));
    runInInjectionContext(injector, () =>
      packs.packResource(() => ({ courseId: 'c1', versionId: 'p1' })),
    );
    runInInjectionContext(injector, () => packs.packResource(() => undefined));
    flushResources();

    http.expectOne('/api/llm/courses/c1/rubric-packs').flush({ items: [] });
    http.expectOne('/api/llm/courses/c1/rubric-packs/p1').flush({});
  });

  it('reads a preset with the course it is read for', () => {
    runInInjectionContext(TestBed.inject(Injector), () =>
      TestBed.inject(EvaluationPresetsService).detailResource(() => ({
        courseId: 'c1',
        presetId: 'p1',
      })),
    );
    flushResources();

    const request = http.expectOne(req => req.url === '/api/llm/evaluation-presets/p1');
    expect(request.request.params.get('course_id')).toBe('c1');
    request.flush({});
  });

  it('queues a shadow run with the key of its intent', () => {
    TestBed.inject(CourseShadowRunsService)
      .start(
        'c1',
        {
          candidate_rubric_version_id: 'r2',
          source: 'GOLDEN_SET',
          golden_set_version_id: 'g1',
        },
        'key-2',
      )
      .subscribe();

    const request = http.expectOne('/api/llm/courses/c1/shadow-runs');
    expect(request.request.headers.get('Idempotency-Key')).toBe('key-2');
    expect(request.request.body).toEqual({
      candidate_rubric_version_id: 'r2',
      source: 'GOLDEN_SET',
      golden_set_version_id: 'g1',
    });
    request.flush({}, { status: 202, statusText: 'Accepted' });
  });

  it('reads the runs and one run of the course', () => {
    const service = TestBed.inject(CourseShadowRunsService);
    const injector = TestBed.inject(Injector);
    runInInjectionContext(injector, () => service.runsResource(() => 'c1'));
    runInInjectionContext(injector, () =>
      service.runResource(() => ({ courseId: 'c1', runId: 'run 1' })),
    );
    runInInjectionContext(injector, () => service.runsResource(() => undefined));
    flushResources();

    http.expectOne('/api/llm/courses/c1/shadow-runs').flush({ items: [] });
    http.expectOne('/api/llm/courses/c1/shadow-runs/run%201').flush({});
  });
});
