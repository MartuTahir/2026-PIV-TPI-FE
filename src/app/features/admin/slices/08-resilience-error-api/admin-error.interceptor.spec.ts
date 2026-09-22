// @vitest-environment jsdom
import '@angular/compiler';
import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed, getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';

const testBed = getTestBed();
if (!testBed.platform) {
  testBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
}

import { AdminErrorNotificationService } from './data-access/admin-error-notification.service';
import { ErrorApi } from './data-access/error-api.model';
import { adminErrorInterceptor } from './admin-error.interceptor';

const testBadRequest: ErrorApi = {
  timestamp: '2026-09-22T00:00:00Z',
  status: 400,
  error: 'Bad Request',
  message: 'Invalid parameter value',
};

describe('adminErrorInterceptor', () => {
  let httpClient: HttpClient;
  let httpTestingController: HttpTestingController;
  let notificationService: AdminErrorNotificationService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([adminErrorInterceptor])),
        provideHttpClientTesting(),
        AdminErrorNotificationService,
      ],
    });

    httpClient = TestBed.inject(HttpClient);
    httpTestingController = TestBed.inject(HttpTestingController);
    notificationService = TestBed.inject(AdminErrorNotificationService);
    notificationService.clear();
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('adapts and notifies Backoffice error responses with ErrorApi payload', () => {
    let capturedError: unknown;

    httpClient.get('/api/administration/parameters').subscribe({
      next: () => {
        throw new Error('Expected request to fail');
      },
      error: (err: unknown) => {
        capturedError = err;
      },
    });

    const req = httpTestingController.expectOne('/api/administration/parameters');
    req.flush(testBadRequest, { status: 400, statusText: 'Bad Request' });

    const errorResult = capturedError as ErrorApi;
    expect(errorResult.status).toBe(400);
    expect(errorResult.error).toBe('Bad Request');
    expect(errorResult.message).toBe(testBadRequest.message);

    const notifications = notificationService.notifications();
    expect(notifications.length).toBe(1);
    expect(notifications[0]?.type).toBe('error');
    expect(notifications[0]?.title).toBe('Bad Request');
    expect(notifications[0]?.message).toBe(testBadRequest.message);
    expect(notifications[0]?.status).toBe(400);
    expect(notificationService.activeError()).toBe(notifications[0] ?? null);
  });

  it('bypasses external error responses without notification or adaptation', () => {
    let capturedError: unknown;

    httpClient.get('/api/courses/institution').subscribe({
      next: () => {
        throw new Error('Expected request to fail');
      },
      error: (err: unknown) => {
        capturedError = err;
      },
    });

    const req = httpTestingController.expectOne('/api/courses/institution');
    const externalRawError = { status: 404, statusText: 'Not Found' };
    req.flush(externalRawError, { status: 404, statusText: 'Not Found' });

    expect(capturedError instanceof HttpErrorResponse).toBe(true);
    expect(notificationService.notifications().length).toBe(0);
    expect(notificationService.activeError()).toBeNull();
  });

  it('passes Backoffice successful responses transparently', () => {
    let capturedData: unknown;

    httpClient.get('/api/administration/llm-providers').subscribe({
      next: data => {
        capturedData = data;
      },
    });

    const req = httpTestingController.expectOne('/api/administration/llm-providers');
    const samplePayload = { providers: ['openai', 'anthropic'] };
    req.flush(samplePayload);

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

    const req = httpTestingController.expectOne('/api/auth/me');
    const sampleUser = { id: 'u1', username: 'admin' };
    req.flush(sampleUser);

    expect(capturedData).toEqual(sampleUser);
    expect(notificationService.notifications().length).toBe(0);
  });
});
