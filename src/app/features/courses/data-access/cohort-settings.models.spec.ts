import { cohortDisplayName, readCohortSettings } from './cohort-settings.models';

describe('cohort settings helpers', () => {
  it('reads the configurable text values from the settings', () => {
    expect(
      readCohortSettings({ displayName: 'Comisión 1', description: 'Martes', color: '#3A86FF' }),
    ).toEqual({ displayName: 'Comisión 1', description: 'Martes', color: '#3A86FF' });
  });

  it('ignores missing, unknown and non-text values', () => {
    expect(readCohortSettings({ displayName: 42, maxStudents: 40 })).toEqual({
      displayName: '',
      description: '',
      color: '',
    });
    expect(readCohortSettings(null)).toEqual({ displayName: '', description: '', color: '' });
    expect(readCohortSettings(undefined)).toEqual({ displayName: '', description: '', color: '' });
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
