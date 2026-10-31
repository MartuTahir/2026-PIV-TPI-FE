import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { Page } from '../../data-access/calibration.models';
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import { RubricPack } from '../../data-access/catalogs.models';
import { RubricPacksPageComponent } from './rubric-packs-page.component';

const PACK: RubricPack = {
  id: 'p1',
  family_id: 'f1',
  version: 2,
  name: 'Depuración',
  state: 'PUBLISHED',
  revision: 1,
  dimensions: [],
};

describe('RubricPacksPageComponent', () => {
  let list: FakeResource<Page<RubricPack> | undefined>;
  let create: Mock;
  let navigate: Mock;

  function render(
    items: RubricPack[] | undefined,
    canWrite = true,
  ): {
    host: HTMLElement;
    page: RubricPacksPageComponent;
  } {
    list = fakeResource<Page<RubricPack> | undefined>(items && { items });
    create = vi.fn(() => of({ ...PACK, id: 'new', state: 'DRAFT' }));
    TestBed.configureTestingModule({
      imports: [RubricPacksPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        {
          provide: CourseRubricPacksService,
          useValue: { packsResource: (): typeof list => list, create },
        },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), canWrite: signal(canWrite) },
        },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as Mock;
    const fixture = TestBed.createComponent(RubricPacksPageComponent);
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, page: fixture.componentInstance };
  }

  it('listsThePacksWithTheirStateAndALinkToTheEditor', () => {
    const { host, page } = render([PACK]);

    expect(host.textContent).toContain('Depuración');
    expect(host.textContent).toContain('courses.calibration.packs.view');
    expect(page.editorLink('p1')).toEqual([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'rubric-packs',
      'p1',
    ]);
  });

  it('createsAnEmptyDraftAndOpensIt', () => {
    const { page } = render([]);
    page.name.set('  Mi pack ');

    page.create();

    expect(create).toHaveBeenCalledWith('c1', { name: 'Mi pack', dimensions: [] });
    expect(navigate).toHaveBeenCalledWith(page.editorLink('new'));
  });

  it('doesNotCreateWithoutAName', () => {
    const { page } = render([]);

    page.create();

    expect(create).not.toHaveBeenCalled();
  });

  it('explainsARefusedCreate', () => {
    const { page } = render([]);
    page.name.set('x');
    create.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'Nombre largo' } })),
    );
    page.create();
    expect(page.createError()).toBe('courses.calibration.packs.errors.invalid');

    create.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    page.create();
    expect(page.createError()).toBe('courses.calibration.errors.generic');
  });

  it('showsTheEmptyAndErrorStatesAndHidesCreatingFromReaders', () => {
    const empty = render([], false);
    expect(empty.host.textContent).toContain('courses.calibration.packs.empty');
    expect(empty.host.textContent).not.toContain('courses.calibration.packs.createTitle');

    TestBed.resetTestingModule();
    const failed = render(undefined);
    list.error.set(new HttpErrorResponse({ status: 500 }));
    TestBed.tick();
    expect(failed.page.items()).toEqual([]);
  });
});
