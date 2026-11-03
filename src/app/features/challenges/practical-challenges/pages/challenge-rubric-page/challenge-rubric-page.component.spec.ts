import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { beforeEach, describe, expect, it } from 'vitest';

import { ChallengeRubricPageComponent } from './challenge-rubric-page.component';

describe('ChallengeRubricPageComponent', () => {
  function create(query: Record<string, string> = {}): ChallengeRubricPageComponent {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
      ],
    });
    return TestBed.runInInjectionContext(() => new ChallengeRubricPageComponent());
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('returns to the page that opened the node editor', () => {
    const page = create({ returnUrl: '/o/tup/roadmap/teacher/course/c-1/map' });

    expect(page.backLink()).toBe('/o/tup/roadmap/teacher/course/c-1/map');
  });

  it('falls back to the courses list without a return URL', () => {
    const page = create();

    expect(page.backLink()).toEqual(['/courses']);
  });

  it('allows leaving while the rubric has no unsaved work', () => {
    const page = create();

    expect(page.canLeave('/courses')).toBe(true);
    expect(page.leaveOpen()).toBe(false);
  });
});
