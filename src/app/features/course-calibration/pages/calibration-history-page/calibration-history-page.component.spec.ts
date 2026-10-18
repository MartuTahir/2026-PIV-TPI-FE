import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { expect } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { HistoryPage, HistoryRun } from '../../data-access/calibration.models';
import { CourseCalibrationRunsService } from '../../data-access/course-calibration-api';
import { CalibrationHistoryPageComponent } from './calibration-history-page.component';

function run(id: string, state: HistoryRun['state'], extra: Partial<HistoryRun> = {}): HistoryRun {
  return {
    id,
    state,
    rubric_version_id: 'rubric-1234567890',
    golden_set_version_id: 'golden-1234567890',
    created_at: '2026-10-18T10:00:00Z',
    ...extra,
  };
}

describe('CalibrationHistoryPageComponent', () => {
  let fixture: ComponentFixture<CalibrationHistoryPageComponent>;
  let page: CalibrationHistoryPageComponent;
  let resource: FakeResource<HistoryPage | undefined>;
  let asked: () => unknown;

  function render(history: HistoryPage | undefined): HTMLElement {
    resource = fakeResource<HistoryPage | undefined>(history);
    asked = (): unknown => undefined;
    TestBed.configureTestingModule({
      imports: [CalibrationHistoryPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        {
          provide: CourseCalibrationRunsService,
          useValue: {
            historyResource: (query: () => unknown): FakeResource<HistoryPage | undefined> => {
              asked = query;
              return resource;
            },
          },
        },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'c1' }) } },
      ],
    });
    fixture = TestBed.createComponent(CalibrationHistoryPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const PAGE: HistoryPage = {
    items: [
      run('run-aaaa1111', 'PASSED', { mae_final: 3, max_individual_error: 8 }),
      run('run-bbbb2222', 'FAILED', { mae_final: 7, max_individual_error: 12 }),
      run('run-cccc3333', 'RUNNING', { progress: 40 }),
    ],
    page: 0,
    size: 20,
    total_elements: 23,
  };

  it('asks for the first page of the course and lists its runs with a link to each detail', () => {
    const element = render(PAGE);

    expect(asked()).toEqual({ courseId: 'c1', page: 0, size: 20 });
    expect(page.rows()).toHaveLength(3);
    expect(page.rows()[0]['rubric']).toBe('rubric-1');
    expect(page.runLink(page.rows()[0])).toBe('/courses/c1/settings/calibration/runs/run-aaaa1111');
    expect(element.textContent).toContain('courses.calibration.history.open');
  });

  it('tells whether a finished run meets PAR-14 next to its state', () => {
    render(PAGE);

    expect(page.stateText(page.rows()[0])).toContain('courses.calibration.run.pass');
    expect(page.stateText(page.rows()[1])).toContain('courses.calibration.run.fail');
    expect(page.stateText(page.rows()[2])).toBe('courses.calibration.run.state.RUNNING');
    expect(page.stateTone(page.rows()[1])).toBe('danger');
  });

  it('filters the page on screen by state and ignores unknown filters', () => {
    render(PAGE);

    page.setFilter('FAILED');
    expect(page.rows().map(row => row['id'])).toEqual(['run-bbbb2222']);
    page.setFilter('NOPE');
    expect(page.filter()).toBe('FAILED');
    expect(page.filterOptions().find(option => option.value === 'PASSED')?.count).toBe(1);
  });

  it('moves to another page of the history', () => {
    render(PAGE);

    page.setPage(1);

    expect(asked()).toEqual({ courseId: 'c1', page: 1, size: 20 });
  });

  it('shows an empty state when the course has no runs', () => {
    const element = render({ items: [], page: 0, size: 20, total_elements: 0 });

    expect(element.textContent).toContain('courses.calibration.history.emptyTitle');
  });

  it('offers to retry when the history could not be loaded', () => {
    const element = render(undefined);
    resource.error.set(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();

    expect(element.textContent).toContain('courses.calibration.history.loadError');
    element.querySelector<HTMLButtonElement>('generic-empty-state generic-button button')?.click();
    expect(resource.reload).toHaveBeenCalled();
  });
});
