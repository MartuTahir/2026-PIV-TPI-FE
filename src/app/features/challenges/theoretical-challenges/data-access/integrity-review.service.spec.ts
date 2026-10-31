import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../../core/http';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import {
  IntegrityReviewService,
  INTEGRITY_REVIEW_PATH,
  OWN_THEORETICAL_CHALLENGES_PATH,
} from './integrity-review.service';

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

  const flushChallenges = (content: unknown[] = []): void =>
    http
      .expectOne(`/api${OWN_THEORETICAL_CHALLENGES_PATH}`)
      .flush({ content, page: 0, size: 100, total_elements: content.length, total_pages: 1 });

  it('requests the OPEN queue with server pagination and applies the challenge filter', async () => {
    TestBed.tick();
    const first = http.expectOne(`/api${INTEGRITY_REVIEW_PATH}?page=0&size=10&status=OPEN`);
    // The page shows a failed queue in its own error state.
    expect(first.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    first.flush({ items: [], page: 0, size: 10, total: 0 });
    flushChallenges();
    await settled();

    service.challengeId.set('challenge-1');
    TestBed.tick();
    http
      .expectOne(`/api${INTEGRITY_REVIEW_PATH}?page=0&size=10&status=OPEN&challenge_id=challenge-1`)
      .flush({
        items: [
          {
            evaluation_id: 'eval-1',
            content_id: 'content-1',
            challenge_id: 'challenge-1',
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
    expect(service.list.value()?.items[0]?.challengeId).toBe('challenge-1');
  });

  it('names each challenge with the title of the professor own theoretical challenges', async () => {
    TestBed.tick();
    http
      .expectOne(`/api${INTEGRITY_REVIEW_PATH}?page=0&size=10&status=OPEN`)
      .flush({ items: [], page: 0, size: 10, total: 0 });
    flushChallenges([{ id: 'challenge-1', title: 'Parcial de Java' }]);
    await settled();

    expect(service.challengeTitles().get('challenge-1')).toBe('Parcial de Java');
  });

  it('names nothing, without throwing or toasting, when the challenge list fails', async () => {
    TestBed.tick();
    http
      .expectOne(`/api${INTEGRITY_REVIEW_PATH}?page=0&size=10&status=OPEN`)
      .flush({ items: [], page: 0, size: 10, total: 0 });
    const titles = http.expectOne(`/api${OWN_THEORETICAL_CHALLENGES_PATH}`);
    expect(titles.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    titles.flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settled();

    expect(service.challenges.error()).toBeTruthy();
    expect(service.challengeTitles().size).toBe(0);
  });

  it('requests the selected evaluation detail and converts its snake_case fields', async () => {
    TestBed.tick();
    http
      .expectOne(`/api${INTEGRITY_REVIEW_PATH}?page=0&size=10&status=OPEN`)
      .flush({ items: [], page: 0, size: 10, total: 0 });
    flushChallenges();
    await settled();

    const evaluationId = signal('eval-2');
    const detail = TestBed.runInInjectionContext(() => service.detail(evaluationId));
    TestBed.tick();
    const request = http.expectOne(`/api${INTEGRITY_REVIEW_PATH}/eval-2`);
    // The detail page shows a failed read (a 403 included) in its own error state.
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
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
