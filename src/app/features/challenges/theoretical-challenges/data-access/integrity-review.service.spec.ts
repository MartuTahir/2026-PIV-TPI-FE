import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { IntegrityReviewService, INTEGRITY_REVIEW_PATH } from './integrity-review.service';

const settled = (): Promise<void> => TestBed.inject(ApplicationRef).whenStable();

describe('IntegrityReviewService', () => {
  let service: IntegrityReviewService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(IntegrityReviewService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests the OPEN queue with server pagination and applies the content filter', async () => {
    TestBed.tick();
    http
      .expectOne(`/api${INTEGRITY_REVIEW_PATH}?page=0&size=10&status=OPEN`)
      .flush({ items: [], page: 0, size: 10, total: 0 });
    await settled();

    service.contentId.set('content-1');
    TestBed.tick();
    http
      .expectOne(`/api${INTEGRITY_REVIEW_PATH}?page=0&size=10&status=OPEN&content_id=content-1`)
      .flush({
        items: [
          {
            evaluation_id: 'eval-1',
            content_id: 'content-1',
            content_title: 'Parcial 1',
            attempt_label: 'Intento 1',
            student_name: 'Ana Pérez',
            submitted_at: '2026-10-20T12:00:00Z',
            open_flags: 2,
            flagged_questions: 1,
          },
        ],
        page: 0,
        size: 10,
        total: 1,
      });
    await settled();

    expect(service.list.value()?.items[0]?.studentName).toBe('Ana Pérez');
  });

  it('requests the selected evaluation detail and converts its snake_case fields', async () => {
    TestBed.tick();
    http
      .expectOne(`/api${INTEGRITY_REVIEW_PATH}?page=0&size=10&status=OPEN`)
      .flush({ items: [], page: 0, size: 10, total: 0 });
    await settled();

    const evaluationId = signal('eval-2');
    const detail = TestBed.runInInjectionContext(() => service.detail(evaluationId));
    TestBed.tick();
    http.expectOne(`/api${INTEGRITY_REVIEW_PATH}/eval-2`).flush({
      evaluation_id: 'eval-2',
      content_title: 'Parcial 2',
      attempt_label: 'Intento 3',
      student_name: null,
      submitted_at: '2026-10-21T12:00:00Z',
      questions: [],
    });
    await settled();

    expect(detail.value()?.studentName).toBeNull();
  });
});
