import '@angular/compiler';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { HttpGenericService, RequestOptions } from '../../../core/http/http-generic.service';
import {
  type ChatReportCreatedResponse,
  type CreateChatReportPayload,
  type ProfessorReportQueueItem,
  type ResolveReportPayload,
  type ResolveReportResult,
  readReportQueue,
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
    status: 'PENDING',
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
      status: 'PENDING',
      reason: 'HARASSMENT',
      reportedAt: '2026-10-19T18:00:00Z',
    };
    return of(response as unknown as T);
  }

  patch<T, B>(endpoint: string, body: B): Observable<T> {
    this.patchEndpoint = endpoint;
    this.patchBody = body;
    const result: ResolveReportResult = {
      incidentId: 'rep-1',
      reportId: 'rep-1',
      status: 'RESUELTO',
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
    expect(result?.status).toBe('PENDING');
  });

  it('declares reactive resource targeting GET /notifications/chat/courses/:courseId/retained?status=ABIERTO', () => {
    const courseId = signal<string | null>('course-101');
    const status = signal<string>('ABIERTO');

    service.getReportsResource(courseId, status);

    const request = httpStub.capturedRequestFns[0]() as HttpResourceRequest;
    expect(request.url).toBe('/notifications/chat/courses/course-101/retained?status=ABIERTO');
  });

  it('returns undefined from resource requestFn when courseId is null', () => {
    const courseId = signal<string | null>(null);

    service.getReportsResource(courseId);

    const request = httpStub.capturedRequestFns[0]();
    expect(request).toBeUndefined();
  });

  it('executes resolveReport PATCH mutation to /notifications/chat/incidents/:id/resolve with notes payload', () => {
    const payload: ResolveReportPayload = {
      resolution: 'ACCEPTED',
      comment: 'Infracción confirmada.',
    };

    let result: ResolveReportResult | undefined;
    service.resolveReport('rep-1', payload).subscribe(res => {
      result = res;
    });

    expect(httpStub.patchEndpoint).toBe('/notifications/chat/incidents/rep-1/resolve');
    expect(httpStub.patchBody).toEqual({
      notes: 'Infracción confirmada.',
      resolutionNotes: 'Infracción confirmada.',
    });
    expect(result?.reportId).toBe('rep-1');
    expect(result?.incidentId).toBe('rep-1');
    expect(result?.status).toBe('RESUELTO');
  });
});

describe('readReportQueue parsing', () => {
  it('parses Spring Data Page with retained incidents into queue items', () => {
    const springPage = {
      content: [
        {
          incident_id: 'inc-100',
          course_id: 'course-101',
          channel_id: 'chan-200',
          origin_message_id: 'msg-300',
          reason: 'USER_REPORT',
          severity: 'HIGH',
          report_reason: 'HARASSMENT',
          status: 'ABIERTO',
          opened_at: '2026-10-20T12:00:00Z',
          resolved_at: null,
          resolved_by: null,
        },
      ],
      totalElements: 1,
      totalPages: 1,
    };

    const parsed = readReportQueue(springPage);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].reportId).toBe('inc-100');
    expect(parsed[0].messageId).toBe('msg-300');
    expect(parsed[0].reasonCategory).toBe('HARASSMENT');
    expect(parsed[0].status).toBe('PENDING');
    expect(parsed[0].llmEvaluation?.severity).toBe('HIGH');
  });

  it('returns empty array when given non-object or empty content', () => {
    expect(readReportQueue(null)).toEqual([]);
    expect(readReportQueue({})).toEqual([]);
    expect(readReportQueue({ content: [] })).toEqual([]);
  });
});

describe('ChatReportsService HTTP wire integration', () => {
  let service: ChatReportsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(ChatReportsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('verifies real HTTP URL and POST method for reporting a message', () => {
    const payload: CreateChatReportPayload = {
      reason: 'HATE_SPEECH',
      comment: 'Mensaje de odio',
    };

    let response: ChatReportCreatedResponse | undefined;
    service.createReport('msg-456', payload).subscribe(res => {
      response = res;
    });

    const req = http.expectOne('/api/notifications/chat/messages/msg-456/report');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);

    req.flush({
      incident_id: 'inc-999',
      message_id: 'msg-456',
      status: 'PENDING',
      reason: 'HATE_SPEECH',
      reported_at: '2026-10-20T12:00:00Z',
    });

    expect(response).toEqual({
      incidentId: 'inc-999',
      messageId: 'msg-456',
      status: 'PENDING',
      reason: 'HATE_SPEECH',
      reportedAt: '2026-10-20T12:00:00Z',
    });
  });

  it('verifies real HTTP URL and PATCH method for resolving an incident with backend-compatible notes', () => {
    const payload: ResolveReportPayload = {
      resolution: 'REJECTED',
      comment: 'Falso positivo, desestimado.',
    };

    let result: ResolveReportResult | undefined;
    service.resolveReport('inc-999', payload).subscribe(res => {
      result = res;
    });

    const req = http.expectOne('/api/notifications/chat/incidents/inc-999/resolve');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      notes: 'Falso positivo, desestimado.',
      resolution_notes: 'Falso positivo, desestimado.',
    });

    req.flush({
      incident_id: 'inc-999',
      course_id: 'course-101',
      channel_id: 'chan-1',
      status: 'RESUELTO',
      resolved_at: '2026-10-20T12:05:00Z',
      resolution_notes: 'Falso positivo, desestimado.',
    });

    expect(result).toEqual({
      incidentId: 'inc-999',
      reportId: 'inc-999',
      courseId: 'course-101',
      channelId: 'chan-1',
      status: 'RESUELTO',
      resolvedAt: '2026-10-20T12:05:00Z',
      resolutionNotes: 'Falso positivo, desestimado.',
    });
  });
});
