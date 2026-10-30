import {
  HttpResourceRef,
  HttpResourceRequest,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../../../core/auth/auth.service';
import { HttpGenericService, RequestOptions } from '../../../../../core/http/http-generic.service';
import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../../core/models/problem-details.model';
import {
  authInterceptor,
  SKIP_ERROR_TOAST,
} from '../../../../../core/interceptors/auth.interceptor';
import { ToastService } from '../../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../../core/services/token-store.service';
import {
  ALERT_THRESHOLDS_ENDPOINT,
  ALERTS_ENDPOINT,
  AlertStatus,
  AlertThresholdRequest,
  MANUAL_ALERTS_ENDPOINT,
  ManualAlertRequest,
} from './alerts.models';
import { AlertsService } from './alerts.service';
import { SKIP_ADMIN_ERROR_NOTIFICATION } from '../../08-resilience-error-api';

interface CapturedCall {
  method: 'POST' | 'PUT' | 'DELETE';
  endpoint: string;
  body?: unknown;
  options?: RequestOptions;
}

class HttpGenericServiceStub {
  readonly capturedCalls: CapturedCall[] = [];
  readonly capturedResourceFns: (() => string | HttpResourceRequest | undefined)[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedResourceFns.push(urlOrRequestFn);
    return {
      value: signal<T | undefined>(undefined),
      isLoading: signal(false),
      error: signal(null),
      status: signal('idle'),
      reload: () => true,
    } as unknown as HttpResourceRef<T | undefined>;
  }

  post<T, B>(endpoint: string, body: B, options?: RequestOptions): Observable<T> {
    this.capturedCalls.push({ method: 'POST', endpoint, body, options });
    return of(body as unknown as T);
  }

  put<T, B>(endpoint: string, body: B, options?: RequestOptions): Observable<T> {
    this.capturedCalls.push({ method: 'PUT', endpoint, body, options });
    return of(body as unknown as T);
  }

  delete<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.capturedCalls.push({ method: 'DELETE', endpoint, options });
    return of({} as T);
  }
}

describe('AlertsService', () => {
  let httpStub: HttpGenericServiceStub;
  let service: AlertsService;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [AlertsService, { provide: HttpGenericService, useValue: httpStub }],
    });
    service = TestBed.inject(AlertsService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('deletes only the selected alert and leaves error feedback to the page', () => {
    service.deleteAlert('alert/one').subscribe();
    const call = httpStub.capturedCalls[0];
    expect(call.method).toBe('DELETE');
    expect(call.endpoint).toBe(`${ALERTS_ENDPOINT}/alert%2Fone`);
    expect(call.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(call.options?.context?.get(SKIP_ADMIN_ERROR_NOTIFICATION)).toBe(true);
  });

  describe('thresholdsResource', () => {
    it('configures resource URL without courseId filter', () => {
      service.thresholdsResource();
      expect(httpStub.capturedResourceFns.length).toBe(1);
      const urlFn = httpStub.capturedResourceFns[0];
      expect(urlFn()).toBe(ALERT_THRESHOLDS_ENDPOINT);
    });

    it('configures resource URL with courseId filter', () => {
      const courseSig = signal('CURS-2W2');
      service.thresholdsResource(courseSig);
      expect(httpStub.capturedResourceFns.length).toBe(1);
      const urlFn = httpStub.capturedResourceFns[0];
      expect(urlFn()).toBe(`${ALERT_THRESHOLDS_ENDPOINT}?courseId=CURS-2W2`);
    });

    it('requests nothing when the account cannot read the thresholds', () => {
      service.thresholdsResource(undefined, false);
      expect(httpStub.capturedResourceFns.length).toBe(1);
      expect(httpStub.capturedResourceFns[0]()).toBeUndefined();
    });

    it('returns undefined when enabled signal evaluates to false', () => {
      const enabled = signal(false);
      service.thresholdsResource(undefined, enabled);
      expect(httpStub.capturedResourceFns.length).toBe(1);
      const urlFn = httpStub.capturedResourceFns[0];
      expect(urlFn()).toBeUndefined();
    });

    it('returns endpoint URL when enabled signal evaluates to true', () => {
      const enabled = signal(true);
      service.thresholdsResource(undefined, enabled);
      expect(httpStub.capturedResourceFns.length).toBe(1);
      const urlFn = httpStub.capturedResourceFns[0];
      expect(urlFn()).toBe(ALERT_THRESHOLDS_ENDPOINT);
    });
  });

  describe('alertsResource', () => {
    it('configures resource URL without filters', () => {
      service.alertsResource();
      expect(httpStub.capturedResourceFns.length).toBe(1);
      const urlFn = httpStub.capturedResourceFns[0];
      expect(urlFn()).toBe(ALERTS_ENDPOINT);
    });

    it('configures resource URL with status and courseId filters', () => {
      const statusSig = signal<AlertStatus | null>('ACTIVE');
      const courseSig = signal<string | null>('CURS-2W2');
      service.alertsResource(statusSig, courseSig);
      expect(httpStub.capturedResourceFns.length).toBe(1);
      const urlFn = httpStub.capturedResourceFns[0];
      expect(urlFn()).toBe(`${ALERTS_ENDPOINT}?status=ACTIVE&courseId=CURS-2W2`);
    });
  });

  describe('bounded history resources', () => {
    it('does not request a hidden tab and tracks its visible page and filters', () => {
      const query = signal({
        page: 2,
        size: 6,
        courseId: 'course / one',
        status: 'ACTIVE' as const,
      });
      const enabled = signal(false);
      service.alertsPage(query, enabled);
      const url = httpStub.capturedResourceFns.at(-1)!;
      expect(url()).toBeUndefined();
      enabled.set(true);
      expect(url()).toBe(
        ALERTS_ENDPOINT + '/page?page=2&size=6&status=ACTIVE&courseId=course+%2F+one',
      );
      query.set({ ...query(), page: 3 });
      expect(url()).toContain('page=3');
    });

    it('requests a manual window and aggregate counters, never entire histories', () => {
      service.manualAlertsPage(signal({ page: 4, size: 10 }), signal(true));
      expect(httpStub.capturedResourceFns.at(-1)?.()).toBe(
        MANUAL_ALERTS_ENDPOINT + '/page?page=4&size=10',
      );
      service.summaryResource();
      expect(httpStub.capturedResourceFns.at(-1)?.()).toBe(ALERTS_ENDPOINT + '/summary');
    });
  });

  describe('mutations', () => {
    it('creates threshold via post()', () => {
      const payload: AlertThresholdRequest = {
        indicator: 'FAILURE_RATE',
        minValue: 0,
        maxValue: 40,
        enabled: true,
      };

      service.createThreshold(payload).subscribe();
      expect(httpStub.capturedCalls).toEqual([
        {
          method: 'POST',
          endpoint: ALERT_THRESHOLDS_ENDPOINT,
          body: payload,
          options: undefined,
        },
      ]);
    });

    it('updates threshold via put()', () => {
      const payload: AlertThresholdRequest = {
        indicator: 'FAILURE_RATE',
        minValue: 10,
        maxValue: 50,
      };

      service.updateThreshold('th-1', payload).subscribe();
      expect(httpStub.capturedCalls).toEqual([
        {
          method: 'PUT',
          endpoint: `${ALERT_THRESHOLDS_ENDPOINT}/th-1`,
          body: payload,
          options: undefined,
        },
      ]);
    });

    it('deletes threshold via delete()', () => {
      service.deleteThreshold('th-1').subscribe();
      expect(httpStub.capturedCalls).toEqual([
        {
          method: 'DELETE',
          endpoint: `${ALERT_THRESHOLDS_ENDPOINT}/th-1`,
          options: undefined,
        },
      ]);
    });

    it('notifies alert without payload via post() to notify endpoint', () => {
      service.notifyAlert('al-1').subscribe();
      const [call] = httpStub.capturedCalls;
      expect(call.method).toBe('POST');
      expect(call.endpoint).toBe(`${ALERTS_ENDPOINT}/al-1/notify`);
      expect(call.body).toEqual({});
      expect(call.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    });

    it('notifies alert with payload containing student IDs and reason', () => {
      const payload = {
        studentIds: ['stu-1', 'stu-2'],
        reason: 'Riesgo académico detectado',
      };
      service.notifyAlert('al-1', payload).subscribe();
      const [call] = httpStub.capturedCalls;
      expect(call.method).toBe('POST');
      expect(call.endpoint).toBe(`${ALERTS_ENDPOINT}/al-1/notify`);
      expect(call.body).toEqual(payload);
      expect(call.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    });
  });

  describe('manual alerts (#11865)', () => {
    it('createManualAlert_postsTheBodyWithTheIdempotencyKeyHeader', () => {
      // GIVEN
      const request: ManualAlertRequest = {
        courseId: 'c-1',
        title: 'Recuperatorio',
        message: 'Es el lunes.',
        recipients: 'SELECTED',
        studentIds: ['stu-1'],
      };

      // WHEN
      service.createManualAlert(request, 'key-1').subscribe();

      // THEN
      expect(httpStub.capturedCalls).toEqual([
        {
          method: 'POST',
          endpoint: MANUAL_ALERTS_ENDPOINT,
          body: request,
          options: { headers: { 'Idempotency-Key': 'key-1' } },
        },
      ]);
    });

    it('manualAlertsResource_readsTheManualAlertsEndpoint', () => {
      // GIVEN / WHEN
      service.manualAlertsResource();

      // THEN
      expect(httpStub.capturedResourceFns.at(-1)?.()).toBe(MANUAL_ALERTS_ENDPOINT);
    });

    it('courseStudentsResource_readsTheTeacherPanelOfTheCourseOnlyOnceOneIsPicked', () => {
      // GIVEN
      const course = signal('');
      service.courseStudentsResource(course);
      const urlOf = httpStub.capturedResourceFns.at(-1);

      // WHEN / THEN
      expect(urlOf?.()).toBeUndefined();
      course.set('cur 2026/2w2');
      expect(urlOf?.()).toBe('/backoffice/reports/courses/cur%202026%2F2w2/teacher');
    });
  });
});

describe('AlertsService notifyAlert interceptor contract', () => {
  let service: AlertsService;
  let http: HttpTestingController;
  let toast: { error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    toast = { error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        HttpGenericService,
        AlertsService,
        provideFakeI18n(),
        { provide: AuthService, useValue: { clearLocalSession: vi.fn() } },
        {
          provide: Router,
          useValue: { url: '/admin/alerts', navigate: vi.fn(), navigateByUrl: vi.fn() },
        },
        { provide: TokenStoreService, useValue: { patchClaims: vi.fn() } },
        { provide: ToastService, useValue: toast },
      ],
    });
    service = TestBed.inject(AlertsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('doesNotToastUnknownProblemDetailBeforeThePageCanShowItsSafeNotificationMessage', () => {
    let failure: unknown;
    service.notifyAlert('al-1').subscribe({ error: (error: unknown) => (failure = error) });

    const request = http.expectOne(`/api${ALERTS_ENDPOINT}/al-1/notify`);
    request.flush(
      {
        type: 'about:blank',
        status: 422,
        title: 'Unprocessable Entity',
        detail: 'SECRET: notification worker diagnostics',
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );

    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(failure).toBeInstanceOf(ApiError);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
