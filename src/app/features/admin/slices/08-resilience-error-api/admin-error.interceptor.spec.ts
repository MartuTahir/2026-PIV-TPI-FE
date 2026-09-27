import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AdminErrorNotificationService } from './data-access/admin-error-notification.service';
import { ERROR_API_FIXTURES } from './data-access/error-api.fixtures';
import { ErrorApi } from './data-access/error-api.model';
import { adminErrorInterceptor } from './admin-error.interceptor';

describe('adminErrorInterceptor', () => {
  let httpClient: HttpClient;
  let httpTestingController: HttpTestingController;
  let notificationService: AdminErrorNotificationService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([adminErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    httpClient = TestBed.inject(HttpClient);
    httpTestingController = TestBed.inject(HttpTestingController);
    notificationService = TestBed.inject(AdminErrorNotificationService);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  function requestAndCaptureError(method: 'GET' | 'PUT', url: string): { error: unknown } {
    const captured: { error: unknown } = { error: undefined };
    const request$ = method === 'GET' ? httpClient.get(url) : httpClient.put(url, { value: '10' });

    request$.subscribe({
      next: () => {
        throw new Error('Expected request to fail');
      },
      error: (err: unknown) => {
        captured.error = err;
      },
    });

    return captured;
  }

  it('adapts and notifies a 400 Backoffice error with ErrorApi payload', () => {
    const captured = requestAndCaptureError('GET', '/api/administration/parameters');

    httpTestingController
      .expectOne('/api/administration/parameters')
      .flush(ERROR_API_FIXTURES.badRequest, { status: 400, statusText: 'Bad Request' });

    const errorResult = captured.error as ErrorApi;
    expect(errorResult).toEqual(ERROR_API_FIXTURES.badRequest);

    const notifications = notificationService.notifications();
    expect(notifications.length).toBe(1);
    expect(notifications[0]?.type).toBe('error');
    expect(notifications[0]?.title).toBe('Bad Request');
    expect(notifications[0]?.message).toBe(ERROR_API_FIXTURES.badRequest.message);
    expect(notifications[0]?.status).toBe(400);
    expect(notificationService.activeError()).toBe(notifications[0] ?? null);
  });

  it('adapts and notifies a Backoffice reports error with ErrorApi payload', () => {
    const captured = requestAndCaptureError('GET', '/api/reports/dashboard');

    httpTestingController
      .expectOne('/api/reports/dashboard')
      .flush(ERROR_API_FIXTURES.serviceUnavailable, {
        status: 503,
        statusText: 'Service Unavailable',
      });

    const errorResult = captured.error as ErrorApi;
    expect(errorResult instanceof HttpErrorResponse).toBe(false);
    expect(errorResult).toEqual(ERROR_API_FIXTURES.serviceUnavailable);

    const notifications = notificationService.notifications();
    expect(notifications.length).toBe(1);
    expect(notifications[0]?.type).toBe('error');
    expect(notifications[0]?.title).toBe('Service Unavailable');
    expect(notifications[0]?.message).toBe(ERROR_API_FIXTURES.serviceUnavailable.message);
    expect(notifications[0]?.status).toBe(503);
  });

  it('adapts and notifies a 409 Backoffice version conflict with ErrorApi payload', () => {
    const captured = requestAndCaptureError('PUT', '/api/administration/parameters/PAR-01');

    httpTestingController
      .expectOne('/api/administration/parameters/PAR-01')
      .flush(ERROR_API_FIXTURES.conflict, { status: 409, statusText: 'Conflict' });

    const errorResult = captured.error as ErrorApi;
    expect(errorResult instanceof HttpErrorResponse).toBe(false);
    expect(errorResult).toEqual(ERROR_API_FIXTURES.conflict);

    const notifications = notificationService.notifications();
    expect(notifications.length).toBe(1);
    expect(notifications[0]?.type).toBe('error');
    expect(notifications[0]?.title).toBe('Conflict');
    expect(notifications[0]?.message).toBe(ERROR_API_FIXTURES.conflict.message);
    expect(notifications[0]?.status).toBe(409);
    expect(notificationService.activeError()).toBe(notifications[0] ?? null);
  });

  it('bypasses external error responses without notification or adaptation', () => {
    const captured = requestAndCaptureError('GET', '/api/courses/institution');

    httpTestingController
      .expectOne('/api/courses/institution')
      .flush({ status: 404 }, { status: 404, statusText: 'Not Found' });

    expect(captured.error instanceof HttpErrorResponse).toBe(true);
    expect(notificationService.notifications().length).toBe(0);
    expect(notificationService.activeError()).toBeNull();
  });

  it('bypasses lookalike administration URLs without notification or adaptation', () => {
    const captured = requestAndCaptureError('GET', '/api/administrations/parameters');

    httpTestingController
      .expectOne('/api/administrations/parameters')
      .flush(ERROR_API_FIXTURES.conflict, { status: 409, statusText: 'Conflict' });

    expect(captured.error instanceof HttpErrorResponse).toBe(true);
    expect(notificationService.notifications().length).toBe(0);
  });

  it('bypasses lookalike reports URLs without notification or adaptation', () => {
    const captured = requestAndCaptureError('GET', '/api/reportsfoo/dashboard');

    httpTestingController
      .expectOne('/api/reportsfoo/dashboard')
      .flush(ERROR_API_FIXTURES.conflict, { status: 409, statusText: 'Conflict' });

    expect(captured.error instanceof HttpErrorResponse).toBe(true);
    expect(notificationService.notifications().length).toBe(0);
  });

  it('falls back to a safe generic message for a malformed Backoffice error body', () => {
    const captured = requestAndCaptureError('GET', '/api/administration/parameters');

    httpTestingController
      .expectOne('/api/administration/parameters')
      .flush({ unexpected: 'shape' }, { status: 500, statusText: 'Internal Server Error' });

    const errorResult = captured.error as ErrorApi;
    expect(errorResult.status).toBe(500);
    expect(typeof errorResult.message).toBe('string');
    expect(errorResult.message.length).toBeGreaterThan(0);

    const notifications = notificationService.notifications();
    expect(notifications.length).toBe(1);
    expect(notifications[0]?.type).toBe('error');
    expect(notifications[0]?.status).toBe(500);
    expect(notifications[0]?.message.length).toBeGreaterThan(0);
  });

  it('passes Backoffice successful responses transparently', () => {
    let capturedData: unknown;

    httpClient.get('/api/administration/llm-providers').subscribe({
      next: data => {
        capturedData = data;
      },
    });

    const samplePayload = { providers: ['openai', 'anthropic'] };
    httpTestingController.expectOne('/api/administration/llm-providers').flush(samplePayload);

    expect(capturedData).toEqual(samplePayload);
    expect(notificationService.notifications().length).toBe(0);
  });

  it('passes non-Backoffice successful responses transparently', () => {
    let capturedData: unknown;

    httpClient.get('/api/auth/me').subscribe({
      next: data => {
        capturedData = data;
      },
    });

    const sampleUser = { id: 'u1', username: 'admin' };
    httpTestingController.expectOne('/api/auth/me').flush(sampleUser);

    expect(capturedData).toEqual(sampleUser);
    expect(notificationService.notifications().length).toBe(0);
  });
});
