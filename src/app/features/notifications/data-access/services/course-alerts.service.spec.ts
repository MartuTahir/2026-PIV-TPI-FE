import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../../core/http/http-context-tokens';
import { SKIP_CASE_CONVERSION } from '../../../../core/interceptors/case-converter.interceptor';
import { CourseAlertRuleView, UpsertCourseAlertRuleRequest } from '../models/course-alerts.model';
import { UserNotification } from '../models/notification.model';
import { CourseAlertsService } from './course-alerts.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  lastGetEndpoint = '';
  lastPutEndpoint = '';
  lastPutBody: unknown;
  lastPostEndpoint = '';
  lastOptions: RequestOptions | undefined;

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.lastGetEndpoint = endpoint;
    this.lastOptions = options;
    return of([
      {
        id: 'rule-1',
        course_id: 'course-101',
        rule_type: 'INACTIVITY',
        threshold_days: 7,
        threshold_percent: 20,
        enabled: true,
        notify_channels: 'IN_APP,TELEGRAM',
        updated_at: '2026-10-18T10:00:00Z',
        updated_by: 'prof-1',
      },
    ] as unknown as T);
  }

  put<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.lastPutEndpoint = endpoint;
    this.lastPutBody = body;
    this.lastOptions = options;
    return of({
      id: 'rule-1',
      course_id: 'course-101',
      rule_type: 'INACTIVITY',
      threshold_days: 5,
      threshold_percent: 15,
      enabled: true,
      notify_channels: 'IN_APP,TELEGRAM',
      updated_at: '2026-10-18T11:00:00Z',
      updated_by: 'prof-1',
    } as unknown as T);
  }

  post<T>(endpoint: string, _body: unknown, options?: RequestOptions): Observable<T> {
    this.lastPostEndpoint = endpoint;
    this.lastOptions = options;
    return of({
      id: 'notif-alert-1',
      userId: 'user-1',
      title: 'Alerta de inactividad',
      body: 'Se detectó un 15% de inactividad',
      isRead: false,
      createdAt: '2026-10-18T12:00:00Z',
      targetUrl: '/courses/course-101',
    } as unknown as T);
  }
}

describe('CourseAlertsService', () => {
  let service: CourseAlertsService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [CourseAlertsService, { provide: HttpGenericService, useValue: httpStub }],
    });
    service = TestBed.inject(CourseAlertsService);
  });

  it('fetches course alert rules with GET', () => {
    let rules: CourseAlertRuleView[] | undefined;
    service.getRules('course-101').subscribe(response => {
      rules = response;
    });

    expect(httpStub.lastGetEndpoint).toBe('/notifications/courses/course-101/alert-rules');
    expect(httpStub.lastOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(rules?.length).toBe(1);
    expect(rules?.[0].threshold_days).toBe(7);
  });

  it('watches course alert rules via resource', () => {
    const courseId = signal('course-101');
    service.createRulesResource(courseId);
    const req = httpStub.capturedRequestFns[0]() as HttpResourceRequest;

    expect(req.url).toBe('/notifications/courses/course-101/alert-rules');
    expect(req.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    // The card shows its own load error.
    expect(req.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('returns undefined from resource when courseId is empty', () => {
    service.createRulesResource(signal(''));

    expect(httpStub.capturedRequestFns[0]()).toBeUndefined();
  });

  it('creates or updates course alert rule with PUT', () => {
    const req: UpsertCourseAlertRuleRequest = {
      rule_type: 'INACTIVITY',
      threshold_days: 5,
      threshold_percent: 15,
      enabled: true,
      notify_channels: 'IN_APP,TELEGRAM',
    };
    let updated: CourseAlertRuleView | undefined;
    service.upsertRule('course-101', req).subscribe(response => {
      updated = response;
    });

    expect(httpStub.lastPutEndpoint).toBe('/notifications/courses/course-101/alert-rules');
    expect(httpStub.lastPutBody).toEqual(req);
    expect(httpStub.lastOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(httpStub.lastOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(updated?.threshold_days).toBe(5);
  });

  it('triggers inactivity alert manually with POST', () => {
    let alert: UserNotification | undefined;
    service.triggerInactivityAlert('course-101').subscribe(response => {
      alert = response;
    });

    expect(httpStub.lastPostEndpoint).toBe('/notifications/courses/course-101/alert-rules/trigger');
    expect(httpStub.lastOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(httpStub.lastOptions?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(alert?.id).toBe('notif-alert-1');
  });
});
