/** Maximum length accepted by the backend for the cohort display name. */
export const DISPLAY_NAME_MAX_LENGTH = 100;

/** Maximum length accepted by the backend for the cohort description. */
export const DESCRIPTION_MAX_LENGTH = 500;

/**
 * Configurable data of a Course Cohort stored by the backend in its `settings`.
 * Missing values are represented as empty strings.
 */
export interface CohortSettings {
  displayName: string;
  description: string;
  color: string;
}

/**
 * Payload of PATCH /course-cohorts/{id}. Omitted fields keep their value and
 * an empty text clears the setting.
 */
export interface UpdateCohortConfigurationRequest {
  displayName?: string;
  description?: string;
  color?: string;
  startDate?: string;
  endDate?: string;
}

/** Named color the user can pick to identify a cohort. */
export interface CohortColorOption {
  value: string;
  label: string;
}

/** Color palette offered in the configuration form; the empty value means no color. */
export const COHORT_COLOR_OPTIONS: CohortColorOption[] = [
  { value: '', label: 'Sin color' },
  { value: '#3A86FF', label: 'Azul' },
  { value: '#2A9D8F', label: 'Verde agua' },
  { value: '#43AA8B', label: 'Verde' },
  { value: '#E9C46A', label: 'Amarillo' },
  { value: '#F4A261', label: 'Naranja' },
  { value: '#E76F51', label: 'Coral' },
  { value: '#9B5DE5', label: 'Violeta' },
  { value: '#F15BB5', label: 'Rosa' },
  { value: '#6C757D', label: 'Gris' },
];

/** Reads the configurable data from a cohort `settings` object, ignoring unknown or non-text values. */
export function readCohortSettings(
  settings: Record<string, unknown> | null | undefined,
): CohortSettings {
  const text = (key: keyof CohortSettings): string => {
    const value = settings?.[key];
    return typeof value === 'string' ? value : '';
  };
  return {
    displayName: text('displayName'),
    description: text('description'),
    color: text('color'),
  };
}

/** Name to show for a cohort: its configured display name, or the course base name. */
export function cohortDisplayName(cohort: {
  courseBaseName: string;
  settings?: Record<string, unknown> | null;
}): string {
  return readCohortSettings(cohort.settings).displayName || cohort.courseBaseName;
}
