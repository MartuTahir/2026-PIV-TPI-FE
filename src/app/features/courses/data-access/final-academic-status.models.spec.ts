import { EnrollmentResponse, FINAL_ACADEMIC_STATUSES } from './enrollment.models';
import {
  FINAL_ACADEMIC_STATUS_LABEL_KEYS,
  changedFinalStatusItems,
  effectiveFinalStatus,
  fillMissingFinalStatuses,
  isFinalAcademicStatus,
  missingFinalStatusCount,
  savedFinalStatus,
} from './final-academic-status.models';

function enrollment(id: string, finalAcademicStatus?: string): EnrollmentResponse {
  return {
    id,
    courseCohortId: 'cohort-1',
    studentId: `student-${id}`,
    status: 'VALIDATED',
    enrollmentType: 'INVITATION',
    finalAcademicStatus,
    active: true,
    createdAt: '2026-03-01T00:00:00Z',
  };
}

describe('final academic status models', () => {
  it('has a label for every catalog code', () => {
    expect(Object.keys(FINAL_ACADEMIC_STATUS_LABEL_KEYS).sort()).toEqual(
      [...FINAL_ACADEMIC_STATUSES].sort(),
    );
  });

  it('recognizes only the catalog codes', () => {
    expect(isFinalAcademicStatus('PROMOTED')).toBe(true);
    expect(isFinalAcademicStatus('DROPPED_OUT')).toBe(true);
    expect(isFinalAcademicStatus('APPROVED')).toBe(false);
    expect(isFinalAcademicStatus(undefined)).toBe(false);
  });

  it('reads the saved status only when the front knows it', () => {
    expect(savedFinalStatus(enrollment('a', 'REGULAR'))).toBe('REGULAR');
    expect(savedFinalStatus(enrollment('b', 'SOMETHING_NEW'))).toBeNull();
    expect(savedFinalStatus(enrollment('c'))).toBeNull();
  });

  it('shows the chosen status over the saved one', () => {
    const row = enrollment('a', 'REGULAR');
    expect(effectiveFinalStatus(row, {})).toBe('REGULAR');
    expect(effectiveFinalStatus(row, { a: 'PROMOTED' })).toBe('PROMOTED');
  });

  it('counts the enrollments the archive would still refuse', () => {
    const rows = [enrollment('a', 'REGULAR'), enrollment('b'), enrollment('c', 'SOMETHING_NEW')];

    // An unknown code is still a status for the backend.
    expect(missingFinalStatusCount(rows)).toBe(1);
    expect(missingFinalStatusCount(rows, { b: 'NOT_REGULAR' })).toBe(0);
  });

  it('sends only the statuses that change', () => {
    const rows = [enrollment('a', 'REGULAR'), enrollment('b'), enrollment('c')];

    expect(changedFinalStatusItems(rows, { a: 'REGULAR', b: 'PROMOTED' })).toEqual([
      { enrollmentId: 'b', finalAcademicStatus: 'PROMOTED' },
    ]);
    expect(changedFinalStatusItems(rows, { a: 'DROPPED_OUT' })).toEqual([
      { enrollmentId: 'a', finalAcademicStatus: 'DROPPED_OUT' },
    ]);
    expect(changedFinalStatusItems(rows, {})).toEqual([]);
  });

  it('fills only the enrollments without a status', () => {
    const rows = [enrollment('a', 'PROMOTED'), enrollment('b'), enrollment('c')];

    expect(fillMissingFinalStatuses(rows, { c: 'DROPPED_OUT' }, 'REGULAR')).toEqual({
      b: 'REGULAR',
      c: 'DROPPED_OUT',
    });
  });
});
