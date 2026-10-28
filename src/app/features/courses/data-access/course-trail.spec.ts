import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { BreadcrumbService } from '../../../core/layout/breadcrumb/breadcrumb.service';
import { provideFakeI18n } from '../../../core/i18n/i18n-testing';
import { CohortContextFacade } from './cohort-context.facade';
import { bindCourseTrail } from './course-trail';

describe('bindCourseTrail', () => {
  const setup = (courseId: string | null): { bind: ReturnType<typeof vi.fn> } => {
    const bind = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n({ 'navbar.items.courses': 'Cursos' }),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(courseId ? { courseId } : {}) },
          },
        },
        { provide: BreadcrumbService, useValue: { bindPageCrumbs: bind } },
        {
          provide: CohortContextFacade,
          useValue: {
            cohort: signal({ id: 'c-1', courseBaseName: 'Programación IV' }),
            loadCohort: vi.fn(),
          },
        },
      ],
    });
    TestBed.runInInjectionContext(() => bindCourseTrail());
    return { bind };
  };

  it('puts the attempt under its course', () => {
    const { bind } = setup('c-1');
    const [crumbs, placement] = bind.mock.calls[0] as [() => unknown, string];

    expect(placement).toBe('trail');
    expect(crumbs()).toEqual([
      { label: 'Cursos', path: '/courses' },
      { label: 'Programación IV', path: '/courses/c-1/general' },
    ]);
  });

  it('leaves the route crumbs when no course travels with the screen', () => {
    expect(setup(null).bind).not.toHaveBeenCalled();
  });
});
