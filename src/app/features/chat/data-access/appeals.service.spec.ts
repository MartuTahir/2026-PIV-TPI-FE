import '@angular/compiler';
import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { Injector, signal } from '@angular/core';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import type {
  AppealQueueItem,
  AppealResolutionPayload,
  AppealResolutionResult,
} from './appeals.models';
import { AppealsService } from './appeals.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  getEndpoint = '';
  getOptions: RequestOptions | undefined;
  patchEndpoint = '';
  patchBody: unknown;

  mockAppealItem: AppealQueueItem = {
    appealId: 'app-1',
    messageId: 'msg-1',
    studentId: 'stu-1',
    studentName: 'Lucas Rojo',
    studentLegajo: '112345',
    blockedContent: 'Mensaje bloqueado de prueba',
    detectedCategory: 'OFFENSIVE_LANGUAGE',
    severity: 'MEDIUM',
    appealReason: 'Descargo del estudiante',
    previousMessage: 'Mensaje anterior',
    nextMessage: 'Mensaje posterior',
    status: 'PENDING',
    createdAt: '2026-10-09T18:00:00Z',
  };

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.getEndpoint = endpoint;
    this.getOptions = options;
    return of([this.mockAppealItem] as unknown as T);
  }

  patch<T, B>(endpoint: string, body: B): Observable<T> {
    this.patchEndpoint = endpoint;
    this.patchBody = body;
    const result: AppealResolutionResult = {
      appealId: 'app-1',
      status: 'ACCEPTED',
      resolvedAt: '2026-10-09T19:00:00Z',
    };
    return of(result as unknown as T);
  }
}

describe('AppealsService', () => {
  let service: AppealsService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    const injector = Injector.create({
      providers: [AppealsService, { provide: HttpGenericService, useValue: httpStub }],
    });
    service = injector.get(AppealsService);
  });

  it('declares reactive resource targeting GET /chat/professor/courses/:courseId/appeals', () => {
    const courseId = signal<string | null>('course-101');
    const status = signal<string>('PENDING');

    service.getAppealsResource(courseId, status);

    const request = httpStub.capturedRequestFns[0]() as HttpResourceRequest;
    expect(request.url).toBe(
      '/notifications/chat/professor/courses/course-101/appeals?status=PENDING',
    );
  });

  it('returns undefined from resource requestFn when courseId is null', () => {
    const courseId = signal<string | null>(null);

    service.getAppealsResource(courseId);

    const request = httpStub.capturedRequestFns[0]();
    expect(request).toBeUndefined();
  });

  it('executes imperative getAppeals query with status param', () => {
    let result: AppealQueueItem[] | undefined;

    service.getAppeals('course-101', 'PENDING').subscribe(items => {
      result = items;
    });

    expect(httpStub.getEndpoint).toBe('/notifications/chat/professor/courses/course-101/appeals');
    expect(httpStub.getOptions?.params).toEqual({ status: 'PENDING' });
    expect(result).toHaveLength(1);
    expect(result?.[0].appealId).toBe('app-1');
  });

  it('executes resolveAppeal PATCH mutation with resolution payload', () => {
    const payload: AppealResolutionPayload = {
      resolutionStatus: 'ACCEPTED',
      resolutionComment: 'Falso positivo admitido.',
    };

    let result: AppealResolutionResult | undefined;
    service.resolveAppeal('app-1', payload).subscribe(res => {
      result = res;
    });

    expect(httpStub.patchEndpoint).toBe('/notifications/chat/professor/appeals/app-1/resolve');
    expect(httpStub.patchBody).toEqual(payload);
    expect(result?.status).toBe('ACCEPTED');
  });
});
