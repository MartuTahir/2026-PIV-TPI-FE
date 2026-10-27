import { HttpContext, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';

import { HttpGenericService, RequestOptions, SKIP_ERROR_TOAST } from '../../../../core/http';

import { DEFAULT_ALERT_RULES } from './attendance.models';
import { AttendanceService } from './attendance.service';

class HttpStub {
  resourceUrls: (string | undefined)[] = [];
  resourceContexts: (HttpContext | undefined)[] = [];
  captured: { method: string; endpoint: string; body?: unknown }[] = [];
  /** Whether each request skipped the global toast, by URL. */
  readonly quiet = new Map<string, boolean>();

  private note(url: string, context: HttpContext | undefined): void {
    this.quiet.set(url, context?.get(SKIP_ERROR_TOAST) === true);
  }

  resource<T>(
    urlFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    const request = urlFn();
    const url = typeof request === 'object' ? request.url : request;
    this.resourceUrls.push(url);
    this.resourceContexts.push(typeof request === 'object' ? request.context : undefined);
    if (url) this.note(url, typeof request === 'object' ? request.context : undefined);
    return {} as HttpResourceRef<T | undefined>;
  }

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.captured.push({ method: 'GET', endpoint });
    this.note(endpoint, options?.context);
    return of([] as T);
  }

  post<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.captured.push({ method: 'POST', endpoint, body });
    this.note(endpoint, options?.context);
    return of({} as T);
  }

  put<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.captured.push({ method: 'PUT', endpoint, body });
    this.note(endpoint, options?.context);
    return of({} as T);
  }

  patch<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.captured.push({ method: 'PATCH', endpoint, body });
    this.note(endpoint, options?.context);
    return of({} as T);
  }

  delete<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.captured.push({ method: 'DELETE', endpoint });
    this.note(endpoint, options?.context);
    return of(undefined as T);
  }
}

describe('AttendanceService', () => {
  let http: HttpStub;
  let service: AttendanceService;
  const base = '/course/course-cohorts/cohort-1/attendance';

  beforeEach(() => {
    http = new HttpStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: http }],
    });
    service = TestBed.inject(AttendanceService);
  });

  it('reads the settings of the cohort, and nothing while there is no cohort', () => {
    service.settings(() => 'cohort-1');
    service.settings(() => undefined);

    expect(http.resourceUrls).toEqual([`${base}/settings`, undefined]);
    expect(http.quiet.get(`${base}/settings`)).toBe(true);
  });

  it('replaces the settings with a PUT', () => {
    service.updateSettings('cohort-1', {
      entryMode: 'KEYS',
      nextStudentKey: 'ArrowDown',
      absenceThresholdType: 'COUNT',
      absenceThresholdCount: 3,
      absenceThresholdPercent: 25,
      qrStepSeconds: 4,
      alertRules: [...DEFAULT_ALERT_RULES],
    });

    expect(http.captured[0].method).toBe('PUT');
    expect(http.captured[0].endpoint).toBe(`${base}/settings`);
    // The settings page shows every failure in its own callout.
    expect(http.quiet.get(`${base}/settings`)).toBe(true);
  });

  it('manages statuses under the cohort', () => {
    service.createStatus('cohort-1', { name: 'Tarde', letter: 'T', color: 'AMBER' });
    service.updateStatus('cohort-1', 's 1', { active: false });
    service.deleteStatus('cohort-1', 's 1');
    service.deleteStatus('cohort-1', 's 1', true);

    expect(http.captured.map(call => `${call.method} ${call.endpoint}`)).toEqual([
      `POST ${base}/statuses`,
      `PATCH ${base}/statuses/s%201`,
      `DELETE ${base}/statuses/s%201`,
      `DELETE ${base}/statuses/s%201?force=true`,
    ]);
    for (const url of [
      `${base}/statuses`,
      `${base}/statuses/s%201`,
      `${base}/statuses/s%201?force=true`,
    ]) {
      expect(http.quiet.get(url)).toBe(true);
    }
  });

  it('looks for the classes of one day and creates classes', () => {
    service.classesOfDay('cohort-1', '2026-10-15');
    service.createClass('cohort-1', { method: 'MANUAL', label: 'Mañana' });

    expect(http.captured[0]).toEqual({
      method: 'GET',
      endpoint: `${base}/classes?date=2026-10-15`,
    });
    expect(http.captured[1]).toEqual({
      method: 'POST',
      endpoint: `${base}/classes`,
      body: { method: 'MANUAL', label: 'Mañana' },
    });
    // The start page shows both failures in its own callout.
    expect(http.quiet.get(`${base}/classes`)).toBe(true);
    expect(http.quiet.get(`${base}/classes?date=2026-10-15`)).toBe(true);
  });

  it('reads a class without a cohort in the path and saves records in bulk', () => {
    service.classDetail(() => 'class-1');
    service.saveRecords('class-1', [{ studentId: 'st-1', statusId: 'present' }]);
    service.history(() => 'cohort-1', { quiet: true });

    expect(http.resourceUrls).toEqual(['/course/attendance/classes/class-1', `${base}/history`]);
    expect(http.quiet.get('/course/attendance/classes/class-1')).toBe(true);
    // Without `quiet` (the QR page) a failed save is left to the global toast.
    expect(http.quiet.get('/course/attendance/classes/class-1/records')).toBe(false);
    service.saveRecords('class-1', [], { quiet: true });
    service.saveStudentObservation('cohort-1', 'st-1', 'Viaja desde lejos');
    expect(http.quiet.get(`${base}/students/st-1/observation`)).toBe(true);
    expect(http.quiet.get('/course/attendance/classes/class-1/records')).toBe(true);
    expect(http.quiet.get(`${base}/history`)).toBe(true);
    expect(http.captured[0]).toEqual({
      method: 'PUT',
      endpoint: '/course/attendance/classes/class-1/records',
      body: { records: [{ studentId: 'st-1', statusId: 'present' }] },
    });
  });

  it('reads the histories quietly only when asked to', () => {
    service.history(() => 'cohort-1');
    service.history(() => 'cohort-1', { quiet: true });
    service.myHistory(() => 'cohort-1', { quiet: true });

    expect(http.resourceUrls).toEqual([`${base}/history`, `${base}/history`, `${base}/me`]);
    expect(http.resourceContexts[0]).toBeUndefined();
    expect(http.resourceContexts[1]?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(http.resourceContexts[2]?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('reads the history of the student and the ranking of the cohort', () => {
    service.myHistory(() => 'cohort-1', { quiet: true });
    service.ranking(() => 'cohort-1');
    service.ranking(() => undefined);

    expect(http.resourceUrls).toEqual([`${base}/me`, `${base}/ranking`, undefined]);
    // The student's progress page and its attendance page show their own error.
    expect(http.quiet.get(`${base}/me`)).toBe(true);
    expect(http.quiet.get(`${base}/ranking`)).toBe(true);
  });

  it('leaves a failed history read to the global toast unless the reader asks for quiet', () => {
    const other = base.replace('cohort-1', 'cohort-2');
    service.history(() => 'cohort-2');
    service.myHistory(() => 'cohort-2');

    expect(http.quiet.get(`${other}/history`)).toBe(false);
    expect(http.quiet.get(`${other}/me`)).toBe(false);
  });

  it('closes and reopens a QR class and asks for its code', () => {
    service.closeClass('class-1');
    service.reopenClass('class-1');
    service.qrToken('class-1');

    expect(http.captured.map(call => `${call.method} ${call.endpoint}`)).toEqual([
      'POST /course/attendance/classes/class-1/close',
      'POST /course/attendance/classes/class-1/reopen',
      'GET /course/attendance/classes/class-1/qr',
    ]);
  });

  it('closes a class on exit with a request that outlives the page', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());

    service.closeClassOnExit('class-1');

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url.endsWith('/course/attendance/classes/class-1/close')).toBe(true);
    expect(init.method).toBe('POST');
    expect(init.keepalive).toBe(true);
    expect(init.credentials).toBe('include');
    fetchSpy.mockRestore();
  });

  it('reads the live state with the optional filters', () => {
    service.live('class-1');
    service.live('class-1', 'HIGH', 'EXTERNAL');

    expect(http.captured.map(call => call.endpoint)).toEqual([
      '/course/attendance/classes/class-1/live',
      '/course/attendance/classes/class-1/live?level=HIGH&network=EXTERNAL',
    ]);
  });

  it('reviews an alert, naming the student only when one is chosen', () => {
    service.resolveAlert('class-1', 'alert-1', 'CONFIRM_PRESENT');
    service.resolveAlert('class-1', 'alert-1', 'SET_ABSENT', 'st-2');

    expect(http.captured[0].body).toEqual({ action: 'CONFIRM_PRESENT' });
    expect(http.captured[1].body).toEqual({ action: 'SET_ABSENT', studentId: 'st-2' });
    expect(http.captured[1].endpoint).toBe(
      '/course/attendance/classes/class-1/alerts/alert-1/resolve',
    );
  });

  it('claims through the public route and confirms through the student route', () => {
    service.claim('class-1', 'token');
    service.currentClaim();
    service.confirm();

    expect(http.captured[0]).toEqual({
      method: 'POST',
      endpoint: '/course/public/attendance/claims',
      body: { classId: 'class-1', token: 'token' },
    });
    expect(http.captured[1]).toEqual({ method: 'GET', endpoint: '/course/attendance/claim' });
    expect(http.captured[2].endpoint).toBe('/course/attendance/confirm');
    // The scan page shows every failure of the claim flow itself.
    for (const url of [
      '/course/public/attendance/claims',
      '/course/attendance/claim',
      '/course/attendance/confirm',
    ]) {
      expect(http.quiet.get(url)).toBe(true);
    }
  });
});
