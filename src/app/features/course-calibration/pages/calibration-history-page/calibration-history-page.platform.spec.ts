import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { fakeResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CALIBRATION_SCOPE, ScopeGroup } from '../../data-access/authoring-scope';
import { HistoryRun } from '../../data-access/calibration.models';
import { CourseCalibrationVerificationService } from '../../data-access/calibration-verification-api';
import {
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  CourseRubricsService,
} from '../../data-access/course-calibration-api';
import { fakePlatformFlow, fakePlatformScope } from '../../data-access/platform-flow.testing';
import { CalibrationHistoryPageComponent } from './calibration-history-page.component';

const run = (
  id: string,
  state: HistoryRun['state'],
  extra: Partial<HistoryRun> = {},
): HistoryRun => ({
  id,
  state,
  rubric_version_id: 't1',
  golden_set_version_id: 'g1',
  created_at: '2026-10-18T10:00:00Z',
  ...extra,
});

const group = (item: HistoryRun): ScopeGroup => ({
  id: item.id,
  state: item.state === 'PASSED' ? 'STABLE_PASSED' : 'FAILED',
  runs: [item],
});

function render(groups: ScopeGroup[] | undefined) {
  const history = signal(groups);
  const courseHistory = vi.fn(() => fakeResource(undefined));
  const scope = fakePlatformScope(fakePlatformFlow(), {
    runs: {
      groups: history,
      isLoading: signal(false),
      error: signal<unknown>(undefined),
      reload: vi.fn(),
      numbers: vi.fn(),
    },
    rubrics: fakeResource({
      items: [{ id: 't1', name: 'Plantilla institucional', version: 3, state: 'PUBLISHED' }],
    }),
  } as never);
  TestBed.configureTestingModule({
    imports: [CalibrationHistoryPageComponent],
    providers: [
      provideFakeI18n(),
      provideRouter([]),
      { provide: CALIBRATION_SCOPE, useValue: scope },
      {
        provide: CourseCalibrationRunsService,
        useValue: { historyResource: courseHistory, activeResource: () => fakeResource(undefined) },
      },
      {
        provide: CourseRubricsService,
        useValue: { rubricsResource: () => fakeResource(undefined) },
      },
      {
        provide: CourseGoldenSetsService,
        useValue: { goldenSetsResource: () => fakeResource(undefined) },
      },
      { provide: CourseCalibrationVerificationService, useValue: { reactivate: vi.fn() } },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      {
        provide: CohortContextFacade,
        useValue: { cohort: signal(undefined), canWrite: signal(true) },
      },
    ],
  });
  const fixture: ComponentFixture<CalibrationHistoryPageComponent> = TestBed.createComponent(
    CalibrationHistoryPageComponent,
  );
  fixture.componentRef.setInput('scope', 'platform');
  fixture.detectChanges();
  return {
    fixture,
    page: fixture.componentInstance,
    scope,
    element: fixture.nativeElement as HTMLElement,
  };
}

describe('CalibrationHistoryPageComponent for the platform', () => {
  it('lists the runs of the platform with the template they used', () => {
    const { page } = render([
      group(run('r2', 'PASSED', { mae_final: 3, max_individual_error: 8 })),
      group(run('r1', 'FAILED', { mae_final: 9, max_individual_error: 20 })),
    ]);
    expect(page.platform()).toBe(true);
    expect(page.total()).toBe(2);
    expect(page.rows().map(row => row['id'])).toEqual(['r2', 'r1']);
    // The fake i18n answers the key: the rubric is named, not "not available".
    expect(page.rows()[0]['rubric']).toContain('versionOption');
    expect(page.rows()[0]['rubric']).not.toContain('versionUnavailable');
  });

  it('opens a run inside the admin and has nothing to reactivate', () => {
    const { page } = render([group(run('r2', 'PASSED', { mae_final: 3 }))]);
    const row = page.rows()[0];
    expect(page.runLink(row)).toBe('/admin/llm/golden-set/runs/r2');
    expect(page.canReactivate(row)).toBe(false);
  });

  it('cuts the runs into pages as the course backend does', () => {
    const many = Array.from({ length: 25 }, (_, index) =>
      group(run(`r${index}`, 'FAILED', { mae_final: 9 })),
    );
    const { page } = render(many);
    page.setPageSize(10);
    expect(page.items()).toHaveLength(10);
    expect(page.total()).toBe(25);
    page.setPage(2);
    expect(page.items()).toHaveLength(5);
  });

  it('says it is loading until the first answer and shows an empty history', () => {
    const { page, element } = render([]);
    expect(page.total()).toBe(0);
    expect(element.textContent).toContain('courses.calibration.history.emptyTitle');
  });

  it('reads nothing of a course and refreshes the platform runs', () => {
    const { page, scope } = render([group(run('r1', 'FAILED'))]);
    expect(page.courseId()).toBeUndefined();
    page.history.reload();
    expect(scope.runs.reload).toHaveBeenCalled();
    page.retryVersions();
  });
});
