import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { PermissionsService } from '../../../core/services/permissions.service';
import { CourseCohortDetail } from '../../courses/data-access/cohort-detail.models';
import { CoursesService } from '../../courses/data-access/courses.service';
import { CourseMarketContextService } from './course-market-context.service';

function cohort(overrides: Partial<CourseCohortDetail> = {}): CourseCohortDetail {
  return {
    id: 'c-1',
    courseBaseId: 'base-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-31',
    ...overrides,
  };
}

describe('CourseMarketContextService', () => {
  let getCohortById: ReturnType<typeof vi.fn>;
  let can: ReturnType<typeof vi.fn>;
  let service: CourseMarketContextService;

  beforeEach(() => {
    getCohortById = vi.fn();
    can = vi.fn().mockReturnValue(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: CoursesService, useValue: { getCohortById } },
        { provide: PermissionsService, useValue: { can } },
      ],
    });
    service = TestBed.inject(CourseMarketContextService);
  });

  it('maps the storefront and catalog capabilities from the permission policy', () => {
    can.mockImplementation((capability: string) => capability === 'manageCourseCatalog');

    expect(service.canManageCatalog()).toBe(true);
    expect(service.canSeeOwnInventory()).toBe(false);
    expect(can).toHaveBeenCalledWith('manageCourseCatalog');
  });

  it('is null without a course and asks for nothing', () => {
    const name = service.courseName(() => undefined);

    expect(name()).toBeNull();
    expect(getCohortById).not.toHaveBeenCalled();
  });

  it('is null while loading and then the configured display name', () => {
    const response = new Subject<CourseCohortDetail>();
    getCohortById.mockReturnValue(response);
    const name = service.courseName(() => 'c-1');

    expect(name()).toBeNull();
    response.next(cohort({ settings: { displayName: 'Comisión 3K1' } }));

    expect(name()).toBe('Comisión 3K1');
  });

  it('exposes the calendar endDate from the same cached cohort', () => {
    getCohortById.mockReturnValue(of(cohort()));
    expect(service.courseEndDate(() => 'c-1')()).toBe('2026-07-31');
    service.courseName(() => 'c-1')();
    expect(getCohortById).toHaveBeenCalledTimes(1);
  });

  it('fetches each course once and serves the next headers from the cache', () => {
    getCohortById.mockReturnValue(of(cohort()));

    expect(service.courseName(() => 'c-1')()).toBe('Programación IV');
    expect(service.courseName(() => 'c-1')()).toBe('Programación IV');

    expect(getCohortById).toHaveBeenCalledTimes(1);
  });

  it('follows the course id when it changes', () => {
    getCohortById.mockImplementation((id: string) =>
      of(cohort({ id, courseBaseName: id === 'c-1' ? 'Programación IV' : 'Programación III' })),
    );
    const courseId = signal('c-1');
    const name = service.courseName(courseId);

    expect(name()).toBe('Programación IV');
    courseId.set('c-2');

    expect(name()).toBe('Programación III');
  });

  it('is read-only only for a read-only professor, from the same lookup', () => {
    getCohortById.mockReturnValue(of(cohort({ professorRole: 'PROFESSOR_READ_ONLY' })));

    expect(service.professorReadOnly(() => 'c-1')()).toBe(true);
    expect(service.courseClosed(() => 'c-1')()).toBe(false);
    expect(getCohortById).toHaveBeenCalledTimes(1);
  });

  it('is not read-only for a titular professor or while the role is unknown', () => {
    getCohortById.mockReturnValue(of(cohort({ professorRole: 'PROFESSOR' })));

    expect(service.professorReadOnly(() => 'c-1')()).toBe(false);
    expect(service.professorReadOnly(() => undefined)()).toBe(false);
  });

  describe('canMutate', () => {
    it('is false until the cohort lookup answers, then true for a titular professor', () => {
      const response = new Subject<CourseCohortDetail>();
      getCohortById.mockReturnValue(response);
      const canMutate = service.canMutate(() => 'c-1');

      expect(canMutate()).toBe(false);
      response.next(cohort({ professorRole: 'PROFESSOR' }));

      expect(canMutate()).toBe(true);
    });

    it('stays false for a read-only professor and for an archived cohort', () => {
      getCohortById.mockReturnValue(of(cohort({ professorRole: 'PROFESSOR_READ_ONLY' })));
      expect(service.canMutate(() => 'c-1')()).toBe(false);

      getCohortById.mockReturnValue(of(cohort({ id: 'c-2', status: 'ARCHIVED' })));
      expect(service.canMutate(() => 'c-2')()).toBe(false);
    });

    it('stays false when the lookup fails or there is no course', () => {
      getCohortById.mockReturnValue(throwError(() => new Error('boom')));

      expect(service.canMutate(() => 'c-1')()).toBe(false);
      expect(service.canMutate(() => undefined)()).toBe(false);
    });
  });

  it('is closed only for an archived course, from the same single lookup as the name', () => {
    getCohortById.mockReturnValue(of(cohort({ status: 'ARCHIVED' })));

    expect(service.courseClosed(() => 'c-1')()).toBe(true);
    expect(service.courseName(() => 'c-1')()).toBe('Programación IV');
    expect(getCohortById).toHaveBeenCalledTimes(1);
  });

  it('is open for a draft course, and while the course is unknown', () => {
    const response = new Subject<CourseCohortDetail>();
    getCohortById.mockReturnValue(response);
    const closed = service.courseClosed(() => 'c-1');

    expect(closed()).toBe(false);
    response.next(cohort({ status: 'DRAFT' }));
    expect(closed()).toBe(false);
    expect(service.courseClosed(() => undefined)()).toBe(false);
  });

  it('retries a course whose lookup failed the next time it is shown', () => {
    getCohortById.mockReturnValueOnce(throwError(() => new Error('down')));
    getCohortById.mockReturnValueOnce(of(cohort()));

    expect(service.courseName(() => 'c-1')()).toBeNull();
    expect(service.courseName(() => 'c-1')()).toBe('Programación IV');
    expect(getCohortById).toHaveBeenCalledTimes(2);
  });

  describe('failed lookups', () => {
    it('reports a failed lookup, and not a pending or answered one', () => {
      const response = new Subject<CourseCohortDetail>();
      getCohortById.mockReturnValue(response);
      const failed = service.courseFailed(() => 'c-1');

      expect(failed()).toBe(false);
      response.error(new Error('down'));

      expect(failed()).toBe(true);
      expect(service.canMutate(() => 'c-1')()).toBe(false);
      expect(service.courseFailed(() => undefined)()).toBe(false);
    });

    it('asks again on retry and clears the failure once the lookup answers', () => {
      const first = new Subject<CourseCohortDetail>();
      getCohortById.mockReturnValueOnce(first);
      getCohortById.mockReturnValueOnce(of(cohort({ professorRole: 'PROFESSOR' })));
      const failed = service.courseFailed(() => 'c-1');
      const canMutate = service.canMutate(() => 'c-1');

      expect(canMutate()).toBe(false);
      expect(failed()).toBe(false);
      first.error(new Error('down'));
      expect(failed()).toBe(true);

      service.retryCourse('c-1');

      expect(canMutate()).toBe(true);
      expect(getCohortById).toHaveBeenCalledTimes(2);
      expect(failed()).toBe(false);
    });
  });
});
