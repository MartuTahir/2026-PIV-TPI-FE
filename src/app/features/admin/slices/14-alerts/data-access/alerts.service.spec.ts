import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../../core/http/http-generic.service';
import {
  ALERT_THRESHOLDS_ENDPOINT,
  ALERTS_ENDPOINT,
  AlertStatus,
  AlertThresholdRequest,
} from './alerts.models';
import { AlertsService } from './alerts.service';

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

    it('triggers evaluation via post() to evaluate endpoint', () => {
      service.evaluateThresholds().subscribe();
      expect(httpStub.capturedCalls).toEqual([
        {
          method: 'POST',
          endpoint: `${ALERTS_ENDPOINT}/evaluate`,
          body: {},
          options: undefined,
        },
      ]);
    });

    it('resolves alert via post() to resolve endpoint', () => {
      service.resolveAlert('al-1').subscribe();
      expect(httpStub.capturedCalls).toEqual([
        {
          method: 'POST',
          endpoint: `${ALERTS_ENDPOINT}/al-1/resolve`,
          body: {},
          options: undefined,
        },
      ]);
    });

    it('notifies alert without payload via post() to notify endpoint', () => {
      service.notifyAlert('al-1').subscribe();
      expect(httpStub.capturedCalls).toEqual([
        {
          method: 'POST',
          endpoint: `${ALERTS_ENDPOINT}/al-1/notify`,
          body: {},
          options: undefined,
        },
      ]);
    });

    it('notifies alert with payload containing student IDs and reason', () => {
      const payload = {
        studentIds: ['stu-1', 'stu-2'],
        reason: 'Riesgo académico detectado',
      };
      service.notifyAlert('al-1', payload).subscribe();
      expect(httpStub.capturedCalls).toEqual([
        {
          method: 'POST',
          endpoint: `${ALERTS_ENDPOINT}/al-1/notify`,
          body: payload,
          options: undefined,
        },
      ]);
    });
  });
});
