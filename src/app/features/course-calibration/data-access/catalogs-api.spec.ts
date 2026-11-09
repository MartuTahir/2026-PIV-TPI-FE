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
  EvaluatorSkillCatalogService,
} from './catalogs-api';
import { isShadowFinished } from './catalogs.models';

describe('catalog rules', () => {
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

  it('retires a published pack with DELETE, quiet: the screen explains a refusal', () => {
    TestBed.inject(CourseRubricPacksService).retire('c1', 'p 1').subscribe();

    const request = http.expectOne('/api/llm/courses/c1/rubric-packs/p%201');
    expect(request.request.method).toBe('DELETE');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(null, { status: 204, statusText: 'No Content' });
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
