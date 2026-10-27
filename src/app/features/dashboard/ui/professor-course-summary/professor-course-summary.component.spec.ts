import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { fakeHttpResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { AttendanceHistory } from '../../../courses/data-access/attendance/attendance.models';
import { AttendanceService } from '../../../courses/data-access/attendance/attendance.service';
import { CourseCohortItem, CohortRole } from '../../../courses/data-access/course-cohort.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { ProfessorCourseSummaryComponent } from './professor-course-summary.component';

const COHORT: CourseCohortItem = {
  id: 'c-1',
  courseBaseName: 'Programación IV',
  status: 'ACTIVE',
  startDate: '2026-03-01',
  endDate: '2026-07-31',
  professorRole: CohortRole.Professor,
};

describe('ProfessorCourseSummaryComponent', () => {
  let fixture: ComponentFixture<ProfessorCourseSummaryComponent>;
  const history = fakeHttpResource<AttendanceHistory | undefined>(undefined);
  const pending = fakeHttpResource<{ totalElements: number } | undefined>(undefined);
  const historySpy = vi.fn(() => history);

  beforeEach(() => {
    history.value.set(undefined);
    history.error.set(undefined);
    historySpy.mockClear();
    TestBed.configureTestingModule({
      imports: [ProfessorCourseSummaryComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: AttendanceService, useValue: { history: historySpy } },
        {
          provide: CoursesService,
          useValue: { getCohortEnrollmentsResource: (): typeof pending => pending },
        },
      ],
    });
    fixture = TestBed.createComponent(ProfessorCourseSummaryComponent);
    fixture.componentRef.setInput('cohort', COHORT);
  });

  it('reports the students with an attendance alert once the history arrives', () => {
    const flagged: { cohortId: string; count: number }[] = [];
    fixture.componentInstance.flaggedChange.subscribe(event => flagged.push(event));
    fixture.detectChanges();

    const [cohortId, options] = historySpy.mock.calls[0] as unknown as [() => string, object];
    expect(cohortId()).toBe('c-1');
    expect(options).toEqual({ quiet: true });
    expect(flagged).toEqual([]);

    history.value.set({ classes: [], students: [], summary: { classesGiven: 4, flaggedCount: 3 } });
    fixture.detectChanges();

    expect(flagged).toEqual([{ cohortId: 'c-1', count: 3 }]);
  });

  it('reports nothing, never a 0, while the history fails', () => {
    const flagged: unknown[] = [];
    fixture.componentInstance.flaggedChange.subscribe(event => flagged.push(event));

    history.error.set(new Error('attendance down'));
    fixture.detectChanges();

    expect(flagged).toEqual([]);
  });
});
