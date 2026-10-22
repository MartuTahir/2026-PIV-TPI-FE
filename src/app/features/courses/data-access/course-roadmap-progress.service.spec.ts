import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { CourseRoadmapProgressService, levelFromTotalXp } from './course-roadmap-progress.service';

describe('CourseRoadmapProgressService', () => {
  let service: CourseRoadmapProgressService;
  let httpMock: { get: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    httpMock = { get: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        CourseRoadmapProgressService,
        { provide: HttpGenericService, useValue: httpMock },
      ],
    });
    service = TestBed.inject(CourseRoadmapProgressService);
  });

  it('calculates level metrics from total XP correctly', () => {
    expect(levelFromTotalXp(0)).toEqual({
      totalXp: 0,
      level: 1,
      currentXp: 0,
      levelXp: 500,
    });

    expect(levelFromTotalXp(600)).toEqual({
      totalXp: 600,
      level: 2,
      currentXp: 100,
      levelXp: 700,
    });
  });

  it('fetches student progress from roadmap endpoint and returns metrics', async () => {
    httpMock.get.mockReturnValue(of({ data: { studentId: 's1', courseId: 'c1', xpTotal: 600 } }));

    const res = await new Promise(resolve => {
      service.getCourseXp('c1', 's1').subscribe(resolve);
    });

    expect(res).toEqual({
      totalXp: 600,
      level: 2,
      currentXp: 100,
      levelXp: 700,
    });
    expect(httpMock.get).toHaveBeenCalledWith('/roadmap/courses/c1/students/s1/progress');
  });

  it('returns null on failure', async () => {
    httpMock.get.mockReturnValue(throwError(() => new Error('Service down')));

    const res = await new Promise(resolve => {
      service.getCourseXp('c1', 's1').subscribe(resolve);
    });

    expect(res).toBeNull();
  });
});
