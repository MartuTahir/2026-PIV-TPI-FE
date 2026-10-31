import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../../core/http';

import { RoadmapProgressApiService, RoadmapStudentRef } from './roadmap-progress-api.service';

describe('RoadmapProgressApiService', () => {
  let api: RoadmapProgressApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(RoadmapProgressApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the course XP from the progress envelope', async () => {
    const xp = firstValueFrom(api.getCourseXp('c-1', 's-1'));

    http.expectOne('/api/roadmap/courses/c-1/students/s-1/progress').flush({
      data: {
        studentId: 's-1',
        courseId: 'c-1',
        xpTotal: 1250,
        currentLives: 3,
        currentStreak: 0,
        maxStreak: 0,
        nodes: [],
      },
      success: true,
      timestamp: '2026-09-27T00:00:00Z',
    });

    expect(await xp).toBe(1250);
  });

  it('queries the course XP only once the student is known, unwrapping the envelope', async () => {
    const ref = signal<RoadmapStudentRef | undefined>(undefined);
    const xp = TestBed.runInInjectionContext(() => api.courseXpResource(ref));

    TestBed.tick();
    http.expectNone(() => true);

    ref.set({ courseId: 'c-1', studentId: 's-1' });
    TestBed.tick();
    const request = http.expectOne('/api/roadmap/courses/c-1/students/s-1/progress');
    // The XP card says the XP is not available.
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      data: { studentId: 's-1', courseId: 'c-1', xpTotal: 900 },
      success: true,
    });
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();

    expect(xp.value()).toBe(900);
  });
});
