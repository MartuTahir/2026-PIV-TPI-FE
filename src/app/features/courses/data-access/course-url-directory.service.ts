import { Location } from '@angular/common';
import { HttpContext } from '@angular/common/http';
import { Injectable, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';

import {
  EMPTY,
  Observable,
  catchError,
  expand,
  finalize,
  map,
  of,
  reduce,
  shareReplay,
  timeout,
} from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { RouteNames } from '../../../core/routing/named-url-serializer';

import { CohortContextFacade } from './cohort-context.facade';
import { CourseCohortPageResponse, MyCohortSummary } from './course-cohort.models';
import { courseRouteNames } from './course-route-names';

/** Resolves readable course URLs using every page of the signed-in user's authorized courses. */
@Injectable({ providedIn: 'root' })
export class CourseUrlDirectory {
  private readonly http = inject(HttpGenericService);
  private readonly auth = inject(AuthService);
  private readonly context = inject(CohortContextFacade);
  private readonly names = inject(RouteNames);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private subjectId: string | null = null;
  private loaded = false;
  private readonly misses = new Set<string>();
  private retryAfter = 0;
  private courses: MyCohortSummary[] = [];
  private pending: Observable<boolean> | null = null;

  constructor() {
    effect(() => {
      const subjectId = this.auth.currentUser()?.id ?? null;
      const cohort = this.context.cohort();
      untracked(() => {
        this.bindSubject(subjectId);
        if (!this.loaded || !cohort) return;
        const previous = this.courses.find(course => course.id === cohort.id);
        if (!previous) return;
        const updated = { ...previous, ...cohort };
        const before = courseRouteNames(this.courses);
        const courses = this.courses.map(course => (course.id === cohort.id ? updated : course));
        const after = courseRouteNames(courses);
        if (JSON.stringify(before) === JSON.stringify(after)) return;
        this.courses = courses;
        this.names.replace('courses', after);
        // A saved display name also updates the address without adding a history entry.
        if (!this.router.currentNavigation()) {
          this.location.replaceState(this.router.url, '', this.location.getState());
        }
      });
    });
  }

  /** Shared in-flight route lookup; a newly created or renamed URL refreshes the directory. */
  load(segment: string): Observable<boolean> {
    this.bindSubject(this.auth.currentUser()?.id ?? null);
    if (!this.subjectId) return of(false);
    if (this.loaded && (this.names.id('courses', segment) || this.names.name('courses', segment))) {
      return of(true);
    }
    if (this.loaded && this.misses.has(segment)) return of(true);
    if (Date.now() < this.retryAfter) return of(false);
    if (this.pending) return this.pending;
    const subjectId = this.subjectId;
    const page = (index: number): Observable<CourseCohortPageResponse> =>
      this.http.get<CourseCohortPageResponse>(`/course/course-cohorts/me?page=${index}&size=100`, {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      });
    const pending = page(0).pipe(
      expand(response =>
        response.page + 1 < response.totalPages ? page(response.page + 1) : EMPTY,
      ),
      reduce((courses, response) => [...courses, ...response.content], [] as MyCohortSummary[]),
      timeout(10_000),
      map(courses => {
        // A lookup started in the previous session must never repopulate this directory.
        if (this.auth.currentUser()?.id !== subjectId) return false;
        this.courses = courses;
        this.names.replace('courses', courseRouteNames(courses));
        this.loaded = true;
        this.misses.add(segment);
        if (!this.router.currentNavigation()) {
          this.location.replaceState(this.router.url, '', this.location.getState());
        }
        return true;
      }),
      catchError(() => {
        if (this.auth.currentUser()?.id === subjectId) this.retryAfter = Date.now() + 30_000;
        return of(false);
      }),
      finalize(() => {
        if (this.pending === pending) this.pending = null;
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    this.pending = pending;
    return pending;
  }

  private bindSubject(subjectId: string | null): void {
    if (subjectId === this.subjectId) return;
    this.subjectId = subjectId;
    this.loaded = false;
    this.misses.clear();
    this.retryAfter = 0;
    this.courses = [];
    this.pending = null;
    this.names.clear('courses');
  }
}
