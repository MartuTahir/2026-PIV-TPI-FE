import { TestBed } from '@angular/core/testing';
import { Params, Router, UrlTree, convertToParamMap, provideRouter } from '@angular/router';
import { it } from 'vitest';

import { attemptRoadmapLink } from './attempt-roadmap-link';

const ATTEMPT_URL = '/challenges/theoretical/attempts/attempt-1';
const ORGANIZATION_ATTEMPT_URL = `/o/acme${ATTEMPT_URL}`;
const WORLD = '/roadmap/play/course-1/unit-1?roadmap=map-2';

describe('attemptRoadmapLink', () => {
  let router: Router;

  const linkFor = (query: Params, currentUrl = ATTEMPT_URL) =>
    attemptRoadmapLink(router, currentUrl, convertToParamMap(query));

  const serialized = (link: ReturnType<typeof linkFor>): string => {
    expect(link).toBeInstanceOf(UrlTree);
    return router.serializeUrl(link as UrlTree);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    router = TestBed.inject(Router);
  });

  describe('when the roadmap opened the attempt', () => {
    it('goes back to the unit', () => {
      expect(linkFor({ courseId: 'course-1', sectionId: 'unit-1' })).toEqual([
        '/roadmap/play',
        'course-1',
        'unit-1',
      ]);
    });

    it('prefers the unit over a returnUrl pointing somewhere else', () => {
      expect(
        linkFor({
          courseId: 'course-1',
          sectionId: 'unit-1',
          returnUrl: '/roadmap/play/course-2/unit-9',
        }),
      ).toEqual(['/roadmap/play', 'course-1', 'unit-1']);
    });
  });

  describe('when an attempts list opened from the world resumed it', () => {
    it('returns to that world keeping the selected roadmap', () => {
      expect(serialized(linkFor({ returnUrl: WORLD }))).toBe(WORLD);
    });

    it('prefers the world over the course alone', () => {
      expect(serialized(linkFor({ courseId: 'course-1', returnUrl: WORLD }))).toBe(WORLD);
    });

    it('returns to a world of the current organization', () => {
      const world = `/o/acme${WORLD}`;

      expect(serialized(linkFor({ returnUrl: world }, ORGANIZATION_ATTEMPT_URL))).toBe(world);
    });
  });

  describe('when only the course is known', () => {
    it('goes to the worlds of the course', () => {
      expect(linkFor({ courseId: 'course-1' })).toEqual(['/roadmap/play', 'course-1']);
    });

    it('falls back to the course when the returnUrl is rejected', () => {
      expect(linkFor({ courseId: 'course-1', returnUrl: 'https://evil.example/x' })).toEqual([
        '/roadmap/play',
        'course-1',
      ]);
    });

    it('ignores an empty unit', () => {
      expect(linkFor({ courseId: 'course-1', sectionId: '' })).toEqual([
        '/roadmap/play',
        'course-1',
      ]);
    });
  });

  describe('when the origin is unknown', () => {
    it('offers no way back without query params', () => {
      expect(linkFor({})).toBeNull();
    });

    it('does not go back with a unit and no course', () => {
      expect(linkFor({ sectionId: 'unit-1' })).toBeNull();
    });

    it.each([
      ['an external host', 'https://evil.example/roadmap/play/course-1/unit-1'],
      ['a protocol-relative URL', '//evil.example/roadmap/play/course-1/unit-1'],
      ['a backslash path', '/\\evil.example/roadmap/play/course-1/unit-1'],
      ['a screen that is not a world', '/courses/course-1/general'],
      ['the worlds of a course without a unit', '/roadmap/play/course-1'],
    ])('rejects %s as returnUrl', (_name: string, returnUrl: string) => {
      expect(linkFor({ returnUrl })).toBeNull();
    });

    it('rejects a world of another organization', () => {
      expect(
        linkFor({ returnUrl: '/o/other/roadmap/play/course-1/unit-1' }, ORGANIZATION_ATTEMPT_URL),
      ).toBeNull();
    });
  });
});
