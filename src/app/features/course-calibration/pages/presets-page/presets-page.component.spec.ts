import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { EvaluationPresetsService } from '../../data-access/catalogs-api';
import {
  PresetDetail,
  PresetPage,
  PresetSummary,
  SEARCH_DEBOUNCE_MS,
} from '../../data-access/catalogs.models';
import { PresetsPageComponent } from './presets-page.component';

const SUMMARY: PresetSummary = {
  id: 'p1',
  title: 'Depuración guiada',
  author_name: 'Docente',
  visibility: 'PUBLIC',
  dimension_count: 2,
  golden_set_case_count: 3,
  created_at: '2026-09-20T13:00:00Z',
};

const DETAIL: PresetDetail = {
  id: 'p1',
  title: 'Depuración guiada',
  description: 'Mide si aísla el error.',
  author_user_id: 'u1',
  author_name: 'Docente',
  visibility: 'PUBLIC',
  suggested_user_prompt: 'Evaluá la depuración.',
  rubric_snapshot: {
    dimensions: [{ key: 'aislamiento', label: 'Aislamiento', criterion: 'Reduce', weight: 100 }],
  },
  golden_set_snapshot: { cases: [{}, {}] },
  created_at: '2026-09-20T13:00:00Z',
};

describe('PresetsPageComponent', () => {
  let fixture: ComponentFixture<PresetsPageComponent>;
  let page: PresetsPageComponent;
  let list: FakeResource<PresetPage | undefined>;
  let detail: FakeResource<PresetDetail | undefined>;
  let api: { presetsResource: Mock; detailResource: Mock; cloneToCourse: Mock };
  let toast: { success: Mock; error: Mock };
  let navigate: Mock;
  let query: () => unknown;

  function render(items: PresetSummary[] = [SUMMARY], canWrite = true): HTMLElement {
    list = fakeResource<PresetPage | undefined>({ items, total: items.length, page: 0, size: 10 });
    detail = fakeResource<PresetDetail | undefined>(DETAIL);
    api = {
      presetsResource: vi.fn((q: () => unknown) => {
        query = q;
        return list;
      }),
      detailResource: vi.fn(() => detail),
      cloneToCourse: vi.fn(() => of({ id: 'pack-1' })),
    };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [PresetsPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: EvaluationPresetsService, useValue: api },
        { provide: ToastService, useValue: toast },
        {
          provide: CohortContextFacade,
          useValue: { cohort: signal({ id: 'c1' }), canWrite: signal(canWrite) },
        },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as Mock;
    fixture = TestBed.createComponent(PresetsPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('searchesFromTheFirstPageWithTheCourse', () => {
    render();
    page.setPage(2);
    page.search('  depuración ');

    expect(query()).toEqual({ courseId: 'c1', q: 'depuración', page: 0, size: 10 });
  });

  it('searchesOnceTheTypingPausesAndAtOnceWhenTheBoxIsCleared', () => {
    vi.useFakeTimers();
    try {
      render();
      page.typed('dep');
      page.typed('depuración');
      expect(query()).toEqual(expect.objectContaining({ q: '' }));

      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
      expect(query()).toEqual(expect.objectContaining({ q: 'depuración' }));

      page.typed('  ');
      expect(query()).toEqual(expect.objectContaining({ q: '' }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('readsADetailOnceWhenItOpensAndAgainOnlyAfterAFailure', () => {
    const host = render();

    page.toggleDetail(SUMMARY, false);
    expect(api.detailResource).not.toHaveBeenCalled();

    page.toggleDetail(SUMMARY, true);
    page.toggleDetail(SUMMARY, true);
    expect(api.detailResource).toHaveBeenCalledTimes(1);
    fixture.detectChanges();
    const value = page.detail('p1')?.value();
    expect(value && page.dimensions(value).length).toBe(1);
    expect(value && page.caseCount(value)).toBe(2);
    expect(host.textContent).toContain('Aislamiento');

    detail.error.set(new HttpErrorResponse({ status: 500 }));
    page.toggleDetail(SUMMARY, true);
    expect(detail.reload).toHaveBeenCalled();
  });

  it('clonesIntoTheCourseAndOpensTheNewPack', () => {
    render();

    page.clone(SUMMARY);

    expect(api.cloneToCourse).toHaveBeenCalledWith('p1', 'c1', expect.any(String));
    expect(toast.success).toHaveBeenCalledWith(
      'courses.calibration.presets.cloned',
      'courses.calibration.presets.clonedWithCases',
    );
    expect(navigate).toHaveBeenCalledWith([
      '/courses',
      'c1',
      'ai-consumption',
      'calibration',
      'rubric-packs',
      'pack-1',
    ]);
    expect(page.cloning()).toBeNull();
  });

  it.each([
    [403, 'courses.calibration.presets.errors.forbidden'],
    [404, 'courses.calibration.presets.errors.notFound'],
    [500, 'courses.calibration.errors.generic'],
  ])('explainsAFailed%sClone', (status, key) => {
    render();
    api.cloneToCourse.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status })));

    page.clone({ ...SUMMARY, golden_set_case_count: 0 });

    expect(toast.error).toHaveBeenCalledWith(key);
    expect(page.cloning()).toBeNull();
  });

  it('readersDoNotSeeTheCloneButtonAndAnEmptySearchSaysSo', () => {
    const host = render([], false);

    expect(host.textContent).toContain('courses.calibration.presets.empty');
    page.search('nada');
    list.value.set({ items: [], total: 0, page: 0, size: 10 });
    fixture.detectChanges();
    expect(host.textContent).toContain('courses.calibration.presets.noMatch');
    expect(host.textContent).not.toContain('courses.calibration.presets.clone');
  });
});
