import { HttpContext, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Observable, of } from 'rxjs';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { HttpGenericService, RequestOptions, SKIP_ERROR_TOAST } from '../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';

import { CohortGroupsService } from './cohort-groups.service';

interface MutationCapture {
  endpoint: string;
  body?: unknown;
  options?: RequestOptions;
}

class HttpGenericServiceStub {
  readonly resourceEndpoints: string[] = [];
  postCapture: MutationCapture | undefined;
  putCapture: MutationCapture | undefined;
  patchCapture: MutationCapture | undefined;
  deleteCapture: MutationCapture | undefined;

  readonly resourceContexts: (HttpContext | undefined)[] = [];

  resource<T>(
    urlFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    const request = urlFn();
    this.resourceEndpoints.push(typeof request === 'string' ? request : (request?.url ?? ''));
    this.resourceContexts.push(typeof request === 'object' ? request.context : undefined);
    return {} as HttpResourceRef<T | undefined>;
  }

  post<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.postCapture = { endpoint, body, options };
    return of({} as T);
  }

  put<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.putCapture = { endpoint, body, options };
    return of({} as T);
  }

  patch<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.patchCapture = { endpoint, body, options };
    return of({} as T);
  }

  delete<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.deleteCapture = { endpoint, options };
    return of({} as T);
  }
}

describe('CohortGroupsService', () => {
  let service: CohortGroupsService;
  let http: HttpGenericServiceStub;

  beforeEach(() => {
    http = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), { provide: HttpGenericService, useValue: http }],
    });
    service = TestBed.inject(CohortGroupsService);
  });

  it('builds resources for groups and paginated student participants', () => {
    service.listGroups(() => 'cohort-1');
    service.listStudents(
      () => 'cohort-1',
      () => 2,
      () => 'Ana Pérez',
    );

    expect(http.resourceEndpoints).toEqual([
      '/course/course-cohorts/cohort-1/groups',
      '/course/course-cohorts/cohort-1/participants?role=STUDENT&page=2&size=100&search=Ana+P%C3%A9rez',
    ]);
    expect(http.resourceContexts[0]).toBeUndefined();
  });

  it('skips the global toast for the groups of a screen that shows the failure itself', () => {
    service.listGroups(() => 'cohort-1', { quiet: true });

    expect(http.resourceEndpoints).toEqual(['/course/course-cohorts/cohort-1/groups']);
    expect(http.resourceContexts[0]?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('creates a group through the default snake_case interceptor', () => {
    service.createGroup('cohort-1', { name: 'Grupo A' }).subscribe();

    expect(http.postCapture?.endpoint).toBe('/course/course-cohorts/cohort-1/groups');
    expect(http.postCapture?.body).toEqual({ name: 'Grupo A' });
    // The groups page shows the failure itself; the case conversion still applies.
    expect(http.postCapture?.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(http.postCapture?.options?.context?.get(SKIP_CASE_CONVERSION)).toBe(false);
  });

  it('uses the enrollment participant id when adding and removing a membership', () => {
    service.addStudentToGroup('cohort-1', 'enrollment-1', 'group-1').subscribe();
    expect(http.putCapture?.endpoint).toContain('/participants/enrollment-1/group');
    expect(http.putCapture?.body).toEqual({ cohortGroupId: 'group-1' });
    expect(http.putCapture?.options).toBeUndefined();

    service.removeStudentFromGroup('cohort-1', 'enrollment-1', 'group-1').subscribe();
    expect(http.deleteCapture?.endpoint).toBe(
      '/course/course-cohorts/cohort-1/participants/enrollment-1/groups/group-1',
    );
  });

  it('moves a student to a group through the default snake_case interceptor', () => {
    service.moveStudentToGroup('cohort-1', 'enrollment-1', 'group-2').subscribe();

    expect(http.patchCapture?.endpoint).toBe(
      '/course/course-cohorts/cohort-1/participants/enrollment-1/group',
    );
    expect(http.patchCapture?.body).toEqual({ cohortGroupId: 'group-2' });
    // The groups page shows the failure itself; the case conversion still applies.
    expect(http.patchCapture?.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(http.patchCapture?.options?.context?.get(SKIP_CASE_CONVERSION)).toBe(false);
  });

  it('updates a group through the default snake_case interceptor', () => {
    service.updateGroup('cohort-1', 'group-1', { name: 'Grupo Modificado' }).subscribe();

    expect(http.putCapture?.endpoint).toBe('/course/course-cohorts/cohort-1/groups/group-1');
    expect(http.putCapture?.body).toEqual({ name: 'Grupo Modificado' });
    // The groups page shows the failure itself; the case conversion still applies.
    expect(http.putCapture?.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(http.putCapture?.options?.context?.get(SKIP_CASE_CONVERSION)).toBe(false);
  });

  it('deletes a group through delete endpoint', () => {
    service.deleteGroup('cohort-1', 'group-1').subscribe();

    expect(http.deleteCapture?.endpoint).toBe('/course/course-cohorts/cohort-1/groups/group-1');
    expect(http.deleteCapture?.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });
});
