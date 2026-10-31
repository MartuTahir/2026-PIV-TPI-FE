import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import {
  BreadcrumbService,
  PageCrumb,
} from '../../../../../core/layout/breadcrumb/breadcrumb.service';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { CohortContextFacade } from '../../../../courses/data-access/cohort-context.facade';
import { ChallengesService } from '../../../data-access/challenges.service';
import { ContentCatalogService } from '../../data-access/content-catalog.service';
import { ChallengeHistoryEntry } from '../../data-access/content-catalog.models';
import { QuizHistoryPageComponent } from './quiz-history-page.component';

describe('QuizHistoryPageComponent', () => {
  const entry: ChallengeHistoryEntry = {
    id: 1,
    contentId: 'content-1',
    versionNumber: 1,
    operation: 'CREATE',
    actorId: 'teacher-1',
    actorRole: 'PROFESSOR',
    restoredFromContentId: null,
    detail: { after: { items: [{ item_version_id: 1, points: 100 }] } },
    occurredAt: '2026-10-27T12:00:00Z',
  };

  it('muestra el historial y restaura solo al escritor del curso', () => {
    const reload = vi.fn();
    const restore = vi.fn(() => of({ contentId: 'content-2' }));
    const context = {
      cohort: signal({ id: 'cohort-1' }),
      canWrite: signal(true),
      membership: signal(null),
      loadCohort: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CohortContextFacade, useValue: context },
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
        {
          provide: ChallengesService,
          useValue: { getChallengeResource: () => ({ value: () => ({ status: 'PUBLISHED' }) }) },
        },
        {
          provide: ContentCatalogService,
          useValue: {
            historyResource: () => ({
              isLoading: () => false,
              error: () => null,
              value: () => [entry],
              reload,
            }),
            restore,
            reload,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(QuizHistoryPageComponent);
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.componentRef.setInput('courseCohortId', 'cohort-1');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Historial del cuestionario',
    );
    expect(fixture.componentInstance.canRestore()).toBe(true);
    fixture.componentInstance.restore(entry);
    expect(restore).toHaveBeenCalledWith('challenge-1', 'content-1');
    expect(reload).toHaveBeenCalled();
    context.canWrite.set(false);
    expect(fixture.componentInstance.canRestore()).toBe(false);
  });

  it('names the editor it came from as the way back, with the course and the way out it had', () => {
    const cohortId = '80673be8-e9a8-4e93-a833-1228df0cfb4c';
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                courseCohortId: cohortId,
                origin: 'course',
                returnUrl: '/courses/course-1',
              }),
            },
          },
        },
        {
          provide: CohortContextFacade,
          useValue: {
            cohort: signal(null),
            canWrite: signal(false),
            membership: signal(null),
            loadCohort: vi.fn(),
          },
        },
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
        {
          provide: ChallengesService,
          useValue: { getChallengeResource: () => ({ value: () => undefined }) },
        },
        {
          provide: ContentCatalogService,
          useValue: {
            historyResource: () => ({
              isLoading: () => false,
              error: () => null,
              value: () => [],
              reload: vi.fn(),
            }),
          },
        },
      ],
    });
    let parent: (() => PageCrumb | null) | undefined;
    vi.spyOn(TestBed.inject(BreadcrumbService), 'bindParentCrumb').mockImplementation(answer => {
      parent = answer;
    });
    const fixture = TestBed.createComponent(QuizHistoryPageComponent);
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.detectChanges();

    const crumb = parent?.();
    expect(crumb?.label).toBe('Mi cuestionario');
    const url = new URL(crumb?.path ?? '', 'http://x');
    expect(url.pathname).toBe('/challenges/theoretical/authoring/challenge-1');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      edit: '1',
      origin: 'course',
      courseCohortId: cohortId,
      returnUrl: '/courses/course-1',
    });
  });
});
