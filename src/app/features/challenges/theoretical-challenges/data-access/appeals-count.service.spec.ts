import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { APPEALS_COUNT_PATH } from './appeal-queue.service';
import { AppealsCountService } from './appeals-count.service';

describe('AppealsCountService', () => {
  let service: AppealsCountService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(AppealsCountService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('consulta la URL exacta con challengeId y mapea pending', async () => {
    const contentId = signal<string | undefined>('uuid-1234');
    const resource = TestBed.runInInjectionContext(() => service.resource(contentId));
    TestBed.tick();

    const req = http.expectOne(`/api${APPEALS_COUNT_PATH}?challengeId=uuid-1234`);
    expect(req.request.method).toBe('GET');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);

    req.flush({ pending: 7 });
    await Promise.resolve();
    TestBed.tick();

    expect(resource.value()).toEqual({ pending: 7 });
    expect(resource.value()?.pending).toBe(7);
  });

  it('manda la cohorte junto con challengeId', () => {
    const resource = TestBed.runInInjectionContext(() =>
      service.resource(
        () => 'content-1',
        () => 'cohort-1',
      ),
    );
    TestBed.tick();
    http
      .expectOne(`/api${APPEALS_COUNT_PATH}?challengeId=content-1&cohortId=cohort-1`)
      .flush({ pending: 0 });
    expect(resource).toBeDefined();
  });

  it('no realiza ninguna petición si challengeId es undefined o vacío', () => {
    const contentId = signal<string | undefined>(undefined);
    const resource = TestBed.runInInjectionContext(() => service.resource(contentId));
    TestBed.tick();

    http.expectNone(`/api${APPEALS_COUNT_PATH}`);
    expect(resource.value()).toBeUndefined();

    contentId.set('   ');
    TestBed.tick();
    http.expectNone(`/api${APPEALS_COUNT_PATH}`);
  });

  it('mapea correctamente pending cuando es cero', async () => {
    const contentId = signal<string | undefined>('uuid-zero');
    const resource = TestBed.runInInjectionContext(() => service.resource(contentId));
    TestBed.tick();

    const req = http.expectOne(`/api${APPEALS_COUNT_PATH}?challengeId=uuid-zero`);
    req.flush({ pending: 0 });
    await Promise.resolve();
    TestBed.tick();

    expect(resource.value()?.pending).toBe(0);
  });
});
