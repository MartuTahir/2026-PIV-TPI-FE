import { provideSpanishI18n } from '../../core/i18n/i18n-testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { RoadmapDataPort } from './data-access/roadmap/roadmap-data.port';
import { provideSessionRole } from './data-access/session/roadmap-role.testing';
import { ROADMAP_ROUTES } from './roadmap.routes';

@Component({ template: '' })
class CoursesStub {}

describe('ROADMAP_ROUTES', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter(ROADMAP_ROUTES),
        provideSessionRole('teacher'),
      ],
    });
  });

  it('redirects the feature root to the home of the current role', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');
    expect(TestBed.inject(Router).url).toBe('/teacher');
  });

  it('sends unknown paths (like the old /login) to the home of the current role', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/login');
    expect(TestBed.inject(Router).url).toBe('/teacher');
  });

  it.each([
    ['/teacher/build/test-cohort', '/teacher/course/test-cohort/map'],
    ['/teacher/section/test-cohort', '/teacher/course/test-cohort/map'],
    ['/teacher/map/test-cohort', '/teacher/course/test-cohort/map'],
    ['/teacher/course/test-cohort', '/teacher/course/test-cohort/map'],
    ['/teacher/course/test-cohort/list', '/teacher/course/test-cohort/map'],
  ])('opens %s on the map of the course (%s)', async (url, target) => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    expect(TestBed.inject(Router).url).toBe(target);
  });

  it.each(['/teacher', '/student', '/badges/test-cohort'])(
    'renders %s with the data ports provided by the route injector',
    async url => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);
      expect(harness.routeNativeElement?.textContent?.length ?? 0).toBeGreaterThan(0);
      expect(() => TestBed.inject(RoadmapDataPort)).toThrow();
    },
  );
});

describe('ROADMAP_ROUTES for a student', () => {
  it.each(['/', '/student/avatar'])(
    'sends %s straight to Courses, not to a blank screen',
    async url => {
      TestBed.configureTestingModule({
        providers: [
          provideSpanishI18n(),
          provideRouter([{ path: 'courses', component: CoursesStub }, ...ROADMAP_ROUTES]),
          provideSessionRole('student'),
        ],
      });
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);

      expect(TestBed.inject(Router).url).toBe('/courses');
    },
  );
});
