/** Home sections that the student can show or hide. */
export type HomeSectionKey = 'attendance' | 'attempts' | 'recentCourses';

/** Persisted preferences for the student dashboard. */
export interface DashboardPreferences {
  /** Which sections are visible on the home screen. */
  visibleSections: HomeSectionKey[];
  /** Maximum number of attendance rows to show before internal scroll. */
  attendanceMaxRows: number;
  /** Maximum number of attempt rows to show before internal scroll. */
  attemptsMaxRows: number;
}

/** Default preferences for new students. */
export const DEFAULT_DASHBOARD_PREFERENCES: DashboardPreferences = {
  visibleSections: ['recentCourses', 'attendance', 'attempts'],
  attendanceMaxRows: 4,
  attemptsMaxRows: 3,
};

/** Storage key for local persistence. */
export const DASHBOARD_PREFERENCES_STORAGE_KEY = 'tpi.dashboard.preferences';
