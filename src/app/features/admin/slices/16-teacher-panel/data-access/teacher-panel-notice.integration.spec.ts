import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { NOTICES_ENDPOINT } from './teacher-panel.models';
import { TeacherPanelService } from './teacher-panel.service';

/** Route the Gateway serves for the manual notice (HU of S3-31/S3-33). */
const NOTICES_URL = `/api${NOTICES_ENDPOINT}`;

/**
 * Cross-testing of S3-33 (Mateo), by Máximo: the manual notice through the real HttpClient and
 * the real case converter. The unit spec of the service stubs `HttpGenericService`, so it never
 * checks what travels; this spec checks the wire against `ManualNoticeRequestDto` and
 * `ManualNoticeResultDto` of the backend (S3-31).
 */
describe('TeacherPanelService.sendManualNotice on the wire (cross-testing S3-33)', () => {
  let service: TeacherPanelService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(TeacherPanelService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('sendManualNotice_anyNotice_postsTheSnakeCaseBodyTheBackendValidates', () => {
    // GIVEN
    const courseId = 'COH-2026-1';
    const studentId = '0b6f6a1e-6d1c-4c52-9a52-6f2f7f4d1c11';

    // WHEN
    service.sendManualNotice(courseId, studentId, 'Refuerzo de recursión', 'key-1').subscribe();

    // THEN
    const request = httpTesting.expectOne(NOTICES_URL);
    expect(request.request.method).toBe('POST');
    // ManualNoticeRequestDto reads course_id, student_id and reason (@JsonProperty).
    expect(request.request.body).toEqual({
      course_id: courseId,
      student_id: studentId,
      reason: 'Refuerzo de recursión',
    });
    request.flush({});
  });

  it('sendManualNotice_anyNotice_sendsTheIdempotencyKeyHeaderAsIs', () => {
    // GIVEN
    const key = '5d2f7c1e-9a4b-4c3d-8e2f-1a2b3c4d5e6f';

    // WHEN
    service.sendManualNotice('COH-1', 'stu-1', 'Motivo', key).subscribe();

    // THEN: the header is not a body key, so the converter must leave its name and value alone
    const request = httpTesting.expectOne(NOTICES_URL);
    expect(request.request.headers.get('Idempotency-Key')).toBe(key);
    request.flush({});
  });

  it('sendManualNotice_snakeCaseAnswer_readsTheResultInCamelCase', async () => {
    // GIVEN
    const result = firstValueFrom(service.sendManualNotice('COH-1', 'stu-1', 'Motivo', 'key-2'));

    // WHEN: ManualNoticeResultDto as it travels
    httpTesting.expectOne(NOTICES_URL).flush({
      notice_id: 'notice-9',
      event_id: 'evt-9',
      created_at: '2026-10-20T22:00:00Z',
      replayed: true,
    });

    // THEN
    expect(await result).toEqual({
      noticeId: 'notice-9',
      eventId: 'evt-9',
      createdAt: '2026-10-20T22:00:00Z',
      replayed: true,
    });
  });

  it('sendManualNotice_sameKeyTwice_sendsTheSameKeySoTheBackendAnswersTheStoredNotice', () => {
    // GIVEN a first attempt that failed and the retry the page makes with the same key
    service
      .sendManualNotice('COH-1', 'stu-1', 'Motivo', 'key-retry')
      .subscribe({ error: () => undefined });
    httpTesting
      .expectOne(NOTICES_URL)
      .flush(null, { status: 503, statusText: 'Service Unavailable' });

    // WHEN
    service.sendManualNotice('COH-1', 'stu-1', 'Motivo', 'key-retry').subscribe();

    // THEN
    const retry = httpTesting.expectOne(NOTICES_URL);
    expect(retry.request.headers.get('Idempotency-Key')).toBe('key-retry');
    retry.flush({ notice_id: 'notice-1', event_id: 'evt-1', created_at: 'x', replayed: true });
  });

  it('sendManualNotice_reasonOverTheBackendLimit_sendsItWholeAndPropagatesTheErrorApi', async () => {
    // GIVEN one character over REASON_MAX_LENGTH (450) of ManualNoticeRequestDto
    const reason = 'x'.repeat(451);
    const result = firstValueFrom(service.sendManualNotice('COH-1', 'stu-1', reason, 'key-3'));

    // WHEN: the backend answers the ErrorApi of its limit
    const request = httpTesting.expectOne(NOTICES_URL);
    request.flush(
      {
        timestamp: '2026-10-20T22:00:00Z',
        status: 400,
        error: 'Bad Request',
        message: 'reason must contain at most 450 characters',
      },
      { status: 400, statusText: 'Bad Request' },
    );

    // THEN: the front does not cut the reason, and the page gets the backend message
    expect((request.request.body as { reason: string }).reason).toBe(reason);
    const failure = await result.then(
      () => null,
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(HttpErrorResponse);
    expect((failure as HttpErrorResponse).status).toBe(400);
    const errorApi = (failure as HttpErrorResponse).error as { message: string };
    expect(errorApi.message).toBe('reason must contain at most 450 characters');
  });
});
