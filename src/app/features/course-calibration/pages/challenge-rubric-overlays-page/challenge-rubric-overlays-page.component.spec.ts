import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { Page, RubricVersion } from '../../data-access/calibration.models';
import { CourseRubricsService } from '../../data-access/course-calibration-api';
import { ChallengeRubricOverlaysService } from '../../data-access/overlays-api';
import { RubricOverlay, RubricOverlayPage } from '../../data-access/overlays.models';
import { ChallengeRubricOverlaysPageComponent } from './challenge-rubric-overlays-page.component';

const version = (id: string, state: 'DRAFT' | 'PUBLISHED', n: number): RubricOverlay => ({
  id,
  family_id: 'f1',
  version: n,
  name: 'Propia',
  state,
  revision: 1,
  rubric_kind: 'MODULAR_CUSTOM',
  baseline_version_id: 'r1',
});

const rubric = (id: string, state: RubricVersion['state'], n: number): RubricVersion => ({
  id,
  family_id: 'rf',
  version: n,
  name: 'Curso',
  state,
  revision: 1,
});

describe('ChallengeRubricOverlaysPageComponent', () => {
  let fixture: ComponentFixture<ChallengeRubricOverlaysPageComponent>;
  let page: ChallengeRubricOverlaysPageComponent;
  let api: Record<string, Mock>;
  let navigate: Mock;
  let rubricsResource: FakeResource<Page<RubricVersion> | undefined>;

  function render(
    options: {
      versions?: RubricOverlay[];
      rubrics?: RubricVersion[];
      canWrite?: boolean;
      rubricsState?: 'loading' | 'failed';
    } = {},
  ): HTMLElement {
    rubricsResource = fakeResource<Page<RubricVersion> | undefined>(
      options.rubricsState
        ? undefined
        : { items: options.rubrics ?? [rubric('r1', 'PUBLISHED', 1), rubric('r2', 'DRAFT', 2)] },
    );
    rubricsResource.isLoading.set(options.rubricsState === 'loading');
    rubricsResource.error.set(options.rubricsState === 'failed' ? new Error('down') : undefined);
    api = {
      versionsResource: vi.fn((): FakeResource<RubricOverlayPage | undefined> =>
        fakeResource({ items: options.versions ?? [] }),
      ),
      createDraft: vi.fn(() => of(version('v9', 'DRAFT', 1))),
    };
    TestBed.configureTestingModule({
      imports: [ChallengeRubricOverlaysPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: ChallengeRubricOverlaysService, useValue: api },
        {
          provide: CourseRubricsService,
          useValue: {
            rubricsResource: (): FakeResource<Page<RubricVersion> | undefined> => rubricsResource,
          },
        },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), canWrite: signal(options.canWrite ?? true) },
        },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as Mock;
    fixture = TestBed.createComponent(ChallengeRubricOverlaysPageComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('challengeId', 'ch1');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('listsTheNewestVersionFirst', () => {
    render({ versions: [version('v1', 'PUBLISHED', 1), version('v2', 'DRAFT', 2)] });

    expect(page.items().map(item => item.id)).toEqual(['v2', 'v1']);
  });

  it('offersOnlyPublishedCourseRubricsAndPicksTheLatest', () => {
    render({
      rubrics: [
        rubric('r1', 'PUBLISHED', 1),
        rubric('r3', 'PUBLISHED', 3),
        rubric('r4', 'DRAFT', 4),
      ],
    });

    expect(page.baselineOptions().map(option => option.value)).toEqual(['r1', 'r3']);
    expect(page.baselineId()).toBe('r3');
  });

  it('createsADraftAnchoredToTheChosenRubricAndOpensIt', () => {
    render();
    page.name.set('  Mi rúbrica ');

    page.create();

    expect(api['createDraft']).toHaveBeenCalledWith(
      'c1',
      'ch1',
      { name: 'Mi rúbrica', baseline_version_id: 'r1' },
      expect.any(String),
    );
    expect(navigate).toHaveBeenCalledWith([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'challenges',
      'ch1',
      'rubric-overlay',
      'v9',
    ]);
  });

  it('doesNotCreateWithoutAName', () => {
    render();

    page.create();

    expect(api['createDraft']).not.toHaveBeenCalled();
  });

  it('showsTheServersReasonWhenItRefusesTheDraft', () => {
    render();
    api['createDraft'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { detail: 'rúbrica no publicada' } }),
      ),
    );
    page.name.set('Propia');

    page.create();

    expect(page.createError()).toBe('courses.calibration.overlays.errors.createInvalid');
    expect(page.createError()).not.toContain('rúbrica no publicada');
    expect(page.creating()).toBe(false);
  });

  it('doesNotClaimTheCourseHasNoPublishedRubricWhileTheyLoad', () => {
    const element = render({ rubricsState: 'loading' });

    expect(element.textContent).not.toContain('courses.calibration.overlays.noBaseline');
    expect(element.querySelector('generic-skeleton')).not.toBeNull();
  });

  it('offersARetryWhenTheCourseRubricsFailToLoad', () => {
    const element = render({ rubricsState: 'failed' });

    expect(element.textContent).not.toContain('courses.calibration.overlays.noBaseline');
    expect(element.textContent).toContain('courses.calibration.overlays.baselineLoadError');
    const retry = [...element.querySelectorAll('generic-button')].find(button =>
      button.textContent?.includes('courses.calibration.retry'),
    ) as HTMLElement;
    retry.click();
    expect(rubricsResource.reload).toHaveBeenCalled();
  });

  it('hidesTheCreationFormFromAReadOnlyTeacher', () => {
    const element = render({ canWrite: false });

    expect(element.textContent).not.toContain('courses.calibration.overlays.createTitle');
  });
});
