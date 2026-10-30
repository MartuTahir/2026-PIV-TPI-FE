import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { Component, inject, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  Router,
  NavigationStart,
  DefaultUrlSerializer,
  UrlSerializer,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { HttpGenericService } from '../../../core/http';
import { RouteTabsComponent } from '../../../core/layout/route-tabs/route-tabs.component';
import { NamedUrlSerializer, RouteNames } from '../../../core/routing/named-url-serializer';

import { CohortContextFacade } from './cohort-context.facade';
import type { CourseCohortPageResponse, MyCohortSummary } from './course-cohort.models';
import { courseNamedUrlGuard } from './course-named-url.guard';
import { CourseUrlDirectory } from './course-url-directory.service';

@Component({ template: '' })
class CourseRouteProbe {
  readonly cohortId = input<string>();
  readonly route = inject(ActivatedRoute);
}

describe('readable course routing', () => {
  const id = '550e8400-e29b-41d4-a716-446655440000';
  const user = signal<{ id: string } | null>({ id: 'user-1' });
  const cohort = signal<MyCohortSummary | null>(null);
  const summary = {
    id,
    courseBaseName: 'Programación III',
    startDate: '2026-03-01',
    endDate: '2026-07-01',
    status: 'ACTIVE' as const,
  };
  const page: CourseCohortPageResponse = {
    content: [{ ...summary, professorRole: 'PROFESSOR' }],
    page: 0,
    size: 100,
    totalElements: 1,
    totalPages: 1,
  };
  const get = vi.fn<(url: string, options?: unknown) => Observable<CourseCohortPageResponse>>();

  beforeEach(() => {
    user.set({ id: 'user-1' });
    cohort.set(null);
    get.mockReset().mockReturnValue(of(page));
    TestBed.configureTestingModule({
      providers: [
        provideLocationMocks(),
        provideRouter(
          [
            {
              path: 'o/:slug',
              children: [
                {
                  path: 'courses',
                  children: [
                    { path: '', canMatch: [courseNamedUrlGuard], children: [] },
                    { path: 'access-denied', component: CourseRouteProbe },
                    { path: ':cohortId/general', component: CourseRouteProbe },
                  ],
                },
              ],
            },
            {
              path: 'courses',
              children: [
                { path: '', canMatch: [courseNamedUrlGuard], children: [] },
                { path: '', component: CourseRouteProbe },
                { path: 'access-denied', component: CourseRouteProbe },
                { path: 'surveys', component: CourseRouteProbe },
                {
                  path: ':cohortId',
                  children: [
                    { path: 'general', component: CourseRouteProbe },
                    { path: 'participants', component: CourseRouteProbe },
                  ],
                },
              ],
            },
          ],
          withComponentInputBinding(),
        ),
        { provide: UrlSerializer, useClass: NamedUrlSerializer },
        { provide: AuthService, useValue: { currentUser: user } },
        { provide: CohortContextFacade, useValue: { cohort } },
        { provide: HttpGenericService, useValue: { get } },
      ],
    });
  });

  it('opens a self-contained link outside the recipient directory even when it is offline', async () => {
    get.mockReturnValue(throwError(() => new Error('offline')));
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      `/courses/shared-subject~${id}/participants?tab=all#materials`,
      CourseRouteProbe,
    );
    expect(component.cohortId()).toBe(id);
    expect(component.route.snapshot.queryParamMap.get('tab')).toBe('all');
  });

  it('shows a subject name for old UUID URLs while binding the backend ID', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      `/courses/${id}/general?tab=all#resources`,
      CourseRouteProbe,
    );
    expect(component.cohortId()).toBe(id);
    expect(TestBed.inject(Location).path(true)).toBe(
      '/courses/programacion-iii~550e8400-e29b-41d4-a716-446655440000/general?tab=all#resources',
    );
    expect(
      TestBed.inject(Router).serializeUrl(
        TestBed.inject(Router).createUrlTree(['/courses', id, 'participants']),
      ),
    ).toBe('/courses/programacion-iii~550e8400-e29b-41d4-a716-446655440000/participants');
  });

  it('displays organization UUID links as names and binds the backend ID', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      `/o/acme/courses/${id}/general`,
      CourseRouteProbe,
    );
    expect(component.cohortId()).toBe(id);
    expect(TestBed.inject(Router).url).toBe(
      '/o/acme/courses/programacion-iii~550e8400-e29b-41d4-a716-446655440000/general',
    );
  });

  it('resolves a fresh organization named link with one redirect', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const starts: NavigationStart[] = [];
    const subscription = router.events.subscribe(event => {
      if (event instanceof NavigationStart) {
        starts.push(event);
        if (starts.length > 3) throw new Error('Repeated named URL redirect');
      }
    });
    try {
      const component = await harness.navigateByUrl(
        '/o/acme/courses/programacion-iii-11wn0a0/general?tab=all#materials',
        CourseRouteProbe,
      );
      expect(component.cohortId()).toBe(id);
      expect(router.url).toBe(
        '/o/acme/courses/programacion-iii~550e8400-e29b-41d4-a716-446655440000/general?tab=all#materials',
      );
      expect(starts.length).toBe(2);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('does not redirect to the same named URL when parsing cannot resolve it', async () => {
    const harness = await RouterTestingHarness.create();
    vi.spyOn(TestBed.inject(Router), 'parseUrl').mockImplementation(url =>
      new DefaultUrlSerializer().parse(url),
    );
    await harness.navigateByUrl('/o/acme/courses/programacion-iii-11wn0a0/general');
    expect(TestBed.inject(Router).url).toBe('/courses/access-denied');
  });

  it('keeps a named link unchanged without a session', async () => {
    user.set(null);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/courses/programacion-iii-11wn0a0/general');
    expect(TestBed.inject(Router).url).toBe('/courses/programacion-iii-11wn0a0/general');
    expect(get).not.toHaveBeenCalled();
  });

  it('does not wait for the directory on UUID navigation and refreshes the address later', async () => {
    const response = new Subject<CourseCohortPageResponse>();
    get.mockReturnValue(response);
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(`/courses/${id}/general`, CourseRouteProbe);
    expect(component.cohortId()).toBe(id);
    response.next(page);
    response.complete();
    expect(TestBed.inject(Location).path()).toBe(
      '/courses/programacion-iii~550e8400-e29b-41d4-a716-446655440000/general',
    );
  });

  it('remembers missing names across repeated navigation', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/courses/unknown-subject/general');
    await harness.navigateByUrl('/courses/another-unknown/general');
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('opens a shared named deep link from a fresh directory and preserves its child route', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/courses/programacion-iii-11wn0a0/participants?tab=invitations',
      CourseRouteProbe,
    );
    expect(component.cohortId()).toBe(id);
    expect(component.route.snapshot.queryParamMap.get('tab')).toBe('invitations');
    expect(TestBed.inject(Location).path()).toBe(
      '/courses/programacion-iii~550e8400-e29b-41d4-a716-446655440000/participants?tab=invitations',
    );
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('keeps the current route tab selected when its link uses the internal ID', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/courses/${id}/participants`, CourseRouteProbe);
    const fixture = TestBed.createComponent(RouteTabsComponent);
    fixture.componentRef.setInput('navLabel', 'Course sections');
    fixture.componentRef.setInput('items', [
      { id: 'general', label: 'General', href: `/courses/${id}/general` },
      { id: 'participants', label: 'Participants', href: `/courses/${id}/participants` },
    ]);
    fixture.detectChanges();
    const active = (fixture.nativeElement as HTMLElement).querySelector('a[aria-current="page"]');
    expect(active?.textContent?.trim()).toBe('Participants');
    expect(active?.getAttribute('href')).toBe(
      '/courses/programacion-iii~550e8400-e29b-41d4-a716-446655440000/participants',
    );
  });

  it('accepts an old subject label while canonicalizing its stable cohort key', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/courses/old-subject-label-11wn0a0/general',
      CourseRouteProbe,
    );
    expect(component.cohortId()).toBe(id);
    expect(TestBed.inject(Location).path()).toBe(
      '/courses/programacion-iii~550e8400-e29b-41d4-a716-446655440000/general',
    );
  });

  it('walks every server page before resolving a named link', async () => {
    get.mockImplementation((url: string) =>
      of(
        url.includes('page=0')
          ? { ...page, content: [], totalPages: 2 }
          : { ...page, page: 1, totalPages: 2 },
      ),
    );
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/courses/programacion-iii-11wn0a0/general',
      CourseRouteProbe,
    );
    expect(component.cohortId()).toBe(id);
    expect(get.mock.calls.map(call => call[0])).toEqual([
      '/course/course-cohorts/me?page=0&size=100',
      '/course/course-cohorts/me?page=1&size=100',
    ]);
  });

  it('leaves fixed routes alone without loading the directory', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/courses/surveys', CourseRouteProbe);
    expect(get).not.toHaveBeenCalled();
  });

  it('waits thirty seconds before retrying a failed directory request', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    try {
      get.mockReturnValue(throwError(() => new Error('offline')));
      const directory = TestBed.inject(CourseUrlDirectory);
      directory.load('unknown').subscribe();
      directory.load('another').subscribe();
      expect(get).toHaveBeenCalledTimes(1);
      now.mockReturnValue(31_001);
      directory.load('another').subscribe();
      expect(get).toHaveBeenCalledTimes(2);
    } finally {
      now.mockRestore();
    }
  });

  it('retains old UUID deep links when the naming request fails', async () => {
    get.mockReturnValue(throwError(() => new Error('offline')));
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(`/courses/${id}/general`, CourseRouteProbe);
    expect(component.cohortId()).toBe(id);
  });

  it('does not send an unresolved name to a cohort endpoint', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/courses/unknown-subject/general', CourseRouteProbe);
    expect(TestBed.inject(Router).url).toBe('/courses/access-denied');
  });

  it('refreshes the address after the course name is saved', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/courses/${id}/general`, CourseRouteProbe);
    cohort.set({ ...summary, courseBaseName: 'Progra 3 Noche' });
    TestBed.tick();
    expect(TestBed.inject(Location).path()).toBe(
      '/courses/progra-3-noche~550e8400-e29b-41d4-a716-446655440000/general',
    );
    const state = TestBed.inject(Location).getState() as { navigationId?: number };
    expect(typeof state.navigationId).toBe('number');
  });

  it('drops the name directory at the session boundary', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/courses/${id}/general`, CourseRouteProbe);
    user.set(null);
    TestBed.tick();
    expect(TestBed.inject(RouteNames).name('courses', id)).toBeUndefined();
  });

  it('discards an in-flight directory result from the previous session', () => {
    const response = new Subject<CourseCohortPageResponse>();
    get.mockReturnValue(response);
    const result = vi.fn();
    TestBed.inject(CourseUrlDirectory).load(id).subscribe(result);
    user.set({ id: 'user-2' });
    TestBed.tick();
    response.next(page);
    response.complete();
    expect(result).toHaveBeenCalledWith(false);
    expect(TestBed.inject(RouteNames).name('courses', id)).toBeUndefined();
  });
});
