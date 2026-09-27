import { CohortSettings, cohortDisplayName, readCohortSettings } from './cohort-settings.models';

const EMPTY_SETTINGS: CohortSettings = {
  displayName: '',
  description: '',
  color: '',
  modality: '',
  enrollmentStartDate: '',
  enrollmentEndDate: '',
  maxStudents: null,
};

describe('cohort settings helpers', () => {
  it('reads the configurable values from the settings', () => {
    expect(
      readCohortSettings({
        displayName: 'Comisión 1',
        description: 'Martes',
        color: '#3A86FF',
        modality: 'HYBRID',
        enrollmentStartDate: '2026-03-01',
        enrollmentEndDate: '2026-03-15',
        maxStudents: 40,
      }),
    ).toEqual({
      displayName: 'Comisión 1',
      description: 'Martes',
      color: '#3A86FF',
      modality: 'HYBRID',
      enrollmentStartDate: '2026-03-01',
      enrollmentEndDate: '2026-03-15',
      maxStudents: 40,
    });
  });

  it('ignores missing, unknown and malformed values', () => {
    expect(
      readCohortSettings({ displayName: 42, modality: 'ONLINE', maxStudents: '40', other: 1 }),
    ).toEqual(EMPTY_SETTINGS);
    expect(readCohortSettings({ maxStudents: 0 })).toEqual(EMPTY_SETTINGS);
    expect(readCohortSettings(null)).toEqual(EMPTY_SETTINGS);
    expect(readCohortSettings(undefined)).toEqual(EMPTY_SETTINGS);
  });

  it('shows the display name when configured and the course base name otherwise', () => {
    expect(
      cohortDisplayName({
        courseBaseName: 'Programación IV',
        settings: { displayName: 'Comisión 1' },
      }),
    ).toBe('Comisión 1');
    expect(cohortDisplayName({ courseBaseName: 'Programación IV', settings: {} })).toBe(
      'Programación IV',
    );
    expect(cohortDisplayName({ courseBaseName: 'Programación IV' })).toBe('Programación IV');
  });
});
