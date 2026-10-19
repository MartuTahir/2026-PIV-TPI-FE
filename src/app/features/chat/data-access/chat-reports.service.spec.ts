import '@angular/compiler';
import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { Injector, signal } from '@angular/core';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import type {
  CreateChatReportPayload,
  ChatReportCreatedResponse,
  ProfessorReportQueueItem,
  ResolveReportPayload,
  ResolveReportResult,
} from './chat-reports.models';
import { ChatReportsService } from './chat-reports.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  getEndpoint = '';
  getOptions: RequestOptions | undefined;
  postEndpoint = '';
  postBody: unknown;
  patchEndpoint = '';
  patchBody: unknown;

  mockReportItem: ProfessorReportQueueItem = {
    reportId: 'rep-1',
    messageId: 'msg-1',
    reporterId: 'usr-1',
    reporterName: 'Juan Pérez',
    authorId: 'usr-2',
    authorName: 'Carlos López',
    reportedContent: 'Mensaje ofensivo de prueba',
    reasonCategory: 'HARASSMENT',
    reasonComment: 'Agresión en sala',
    reportedAt: '2026-10-19T18:00:00Z',
    status: 'ABIERTO',
    llmEvaluation: {
      decision: 'BLOCK',
      severity: 'MEDIUM',
      category: 'OFFENSIVE',
      classifierUsed: 'llama-guard',
    },
    context: [
      { position: -2, senderName: 'Carlos López', text: 'Mensaje anterior 2' },
      { position: -1, senderName: 'Juan Pérez', text: 'Mensaje anterior 1' },
    ],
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
    return of([this.mockReportItem] as unknown as T);
  }

  post<T, B>(endpoint: string, body: B): Observable<T> {
    this.postEndpoint = endpoint;
    this.postBody = body;
    const response: ChatReportCreatedResponse = {
      incidentId: 'inc-1',
      messageId: 'msg-1',
      status: 'ABIERTO',
      reason: 'HARASSMENT',
      reportedAt: '2026-10-19T18:00:00Z',
    };
    return of(response as unknown as T);
  }

  patch<T, B>(endpoint: string, body: B): Observable<T> {
    this.patchEndpoint = endpoint;
    this.patchBody = body;
    const result: ResolveReportResult = {
      reportId: 'rep-1',
      status: 'ACCEPTED',
      resolvedAt: '2026-10-19T19:00:00Z',
    };
    return of(result as unknown as T);
  }
}

describe('ChatReportsService', () => {
  let service: ChatReportsService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    const injector = Injector.create({
      providers: [ChatReportsService, { provide: HttpGenericService, useValue: httpStub }],
    });
    service = injector.get(ChatReportsService);
  });

  it('submits a new report via POST to /notifications/chat/messages/:messageId/report', () => {
    const payload: CreateChatReportPayload = {
      reason: 'HARASSMENT',
      comment: 'Lenguaje agresivo.',
    };

    let result: ChatReportCreatedResponse | undefined;
    service.createReport('msg-1', payload).subscribe(res => {
      result = res;
    });

    expect(httpStub.postEndpoint).toBe('/notifications/chat/messages/msg-1/report');
    expect(httpStub.postBody).toEqual(payload);
    expect(result?.incidentId).toBe('inc-1');
    expect(result?.status).toBe('ABIERTO');
  });

  it('declares reactive resource targeting GET /notifications/chat/professor/courses/:courseId/reports', () => {
    const courseId = signal<string | null>('course-101');
    const status = signal<string>('PENDING');

    service.getReportsResource(courseId, status);

    const request = httpStub.capturedRequestFns[0]() as HttpResourceRequest;
    expect(request.url).toBe(
      '/notifications/chat/professor/courses/course-101/reports?status=PENDING',
    );
  });

  it('returns undefined from resource requestFn when courseId is null', () => {
    const courseId = signal<string | null>(null);

    service.getReportsResource(courseId);

    const request = httpStub.capturedRequestFns[0]();
    expect(request).toBeUndefined();
  });

  it('executes imperative getReports query with status param', () => {
    let result: ProfessorReportQueueItem[] | undefined;

    service.getReports('course-101', 'PENDING').subscribe(items => {
      result = items;
    });

    expect(httpStub.getEndpoint).toBe('/notifications/chat/professor/courses/course-101/reports');
    expect(httpStub.getOptions?.params).toEqual({ status: 'PENDING' });
    expect(result).toHaveLength(1);
    expect(result?.[0].reportId).toBe('rep-1');
    expect(result?.[0].llmEvaluation?.decision).toBe('BLOCK');
  });

  it('executes resolveReport PATCH mutation with resolution payload', () => {
    const payload: ResolveReportPayload = {
      resolution: 'ACCEPTED',
      comment: 'Infracción confirmada.',
    };

    let result: ResolveReportResult | undefined;
    service.resolveReport('rep-1', payload).subscribe(res => {
      result = res;
    });

    expect(httpStub.patchEndpoint).toBe('/notifications/chat/professor/reports/rep-1/resolve');
    expect(httpStub.patchBody).toEqual(payload);
    expect(result?.status).toBe('ACCEPTED');
  });
});
