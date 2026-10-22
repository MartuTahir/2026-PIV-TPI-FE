import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { ChallengeRubricOverlaysService } from './overlays-api';
import { OverlayInput } from './overlays.models';

const ADDRESS = { courseId: 'c1', challengeId: 'ch1', versionId: 'v1' };
const BASE = '/api/llm/courses/c1/challenges/ch1/rubric-overlay';

describe('ChallengeRubricOverlaysService (wire contract)', () => {
  let http: HttpTestingController;
  let service: ChallengeRubricOverlaysService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(ChallengeRubricOverlaysService);
  });

  afterEach(() => http.verify());

  /** Runs the pending resource requests. */
  function flushResources(): void {
    TestBed.inject(ApplicationRef).tick();
    TestBed.tick();
  }

  it('lists the versions of a challenge, in the wire casing and without the global toast', () => {
    runInInjectionContext(TestBed.inject(Injector), () =>
      service.versionsResource(() => ({ courseId: 'c1', challengeId: 'ch1' })),
    );
    flushResources();

    const request = http.expectOne(BASE);
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ items: [] });
  });

  it('reads one version and its effective profile, the second only when asked', () => {
    runInInjectionContext(TestBed.inject(Injector), () => {
      service.overlayResource(() => ADDRESS);
      service.effectiveResource(() => ADDRESS);
      service.effectiveResource(() => undefined);
    });
    flushResources();

    http.expectOne(`${BASE}/v1`).flush({});
    http.expectOne(`${BASE}/v1/effective`).flush({ dimensions: [] });
  });

  it('creates a draft with the key the backend requires and the baseline in snake_case', () => {
    service
      .createDraft('c1', 'ch1', { name: 'Propia', baseline_version_id: 'r1' }, 'key-1')
      .subscribe();

    const request = http.expectOne(BASE);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe('key-1');
    expect(request.request.body).toEqual({ name: 'Propia', baseline_version_id: 'r1' });
    request.flush({});
  });

  it('saves with the revision as If-Match and keeps the custom_dimensions casing', () => {
    const input: OverlayInput = { name: 'Propia', custom_dimensions: [] };

    service.save(ADDRESS, 7, input).subscribe();

    const request = http.expectOne(`${BASE}/v1`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.headers.get('If-Match')).toBe('7');
    expect(request.request.body).toEqual(input);
    request.flush({});
  });

  it('publishes and makes the next version with an Idempotency-Key each', () => {
    service.publish(ADDRESS, 'k-pub').subscribe();
    service.nextVersion(ADDRESS, 'k-next').subscribe();

    const publish = http.expectOne(`${BASE}/v1/publish`);
    expect(publish.request.method).toBe('POST');
    expect(publish.request.headers.get('Idempotency-Key')).toBe('k-pub');
    publish.flush(null);
    const next = http.expectOne(`${BASE}/v1/next-version`);
    expect(next.request.method).toBe('POST');
    expect(next.request.headers.get('Idempotency-Key')).toBe('k-next');
    next.flush({});
  });

  it('generates a fresh Idempotency-Key when the caller gives none', () => {
    service.publish(ADDRESS).subscribe();

    const publish = http.expectOne(`${BASE}/v1/publish`);
    expect(publish.request.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    publish.flush(null);
  });
});
