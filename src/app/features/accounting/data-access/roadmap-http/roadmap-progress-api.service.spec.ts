import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { RoadmapProgressApiService } from './roadmap-progress-api.service';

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
      data: { studentId: 's-1', courseId: 'c-1', xpTotal: 1250, currentLives: 3, nodes: [] },
      success: true,
      timestamp: '2026-09-27T00:00:00Z',
    });

    expect(await xp).toBe(1250);
  });
});
