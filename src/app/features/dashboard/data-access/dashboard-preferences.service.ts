import { computed, Injectable, signal } from '@angular/core';

import {
  DashboardPreferences,
  DEFAULT_DASHBOARD_PREFERENCES,
  DASHBOARD_PREFERENCES_STORAGE_KEY,
  HomeSectionKey,
} from './dashboard-preferences.models';

/** Service that manages the student's dashboard preferences with localStorage persistence. */
@Injectable({ providedIn: 'root' })
export class DashboardPreferencesService {
  private readonly storage = typeof window !== 'undefined' ? window.localStorage : null;

  private readonly preferencesSignal = signal<DashboardPreferences>(this.loadFromStorage());

  readonly preferences = this.preferencesSignal.asReadonly();

  readonly visibleSections = computed(() => this.preferencesSignal().visibleSections);
  readonly attendanceMaxRows = computed(() => this.preferencesSignal().attendanceMaxRows);
  readonly attemptsMaxRows = computed(() => this.preferencesSignal().attemptsMaxRows);

  private loadFromStorage(): DashboardPreferences {
    if (!this.storage) return DEFAULT_DASHBOARD_PREFERENCES;
    try {
      const raw = this.storage.getItem(DASHBOARD_PREFERENCES_STORAGE_KEY);
      if (!raw) return DEFAULT_DASHBOARD_PREFERENCES;
      const parsed = JSON.parse(raw) as Partial<DashboardPreferences>;
      return { ...DEFAULT_DASHBOARD_PREFERENCES, ...parsed };
    } catch {
      return DEFAULT_DASHBOARD_PREFERENCES;
    }
  }

  private persist(prefs: DashboardPreferences): void {
    if (!this.storage) return;
    this.storage.setItem(DASHBOARD_PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  }

  /** Toggles the visibility of a section. */
  toggleSection(section: HomeSectionKey): void {
    this.preferencesSignal.update(current => {
      const currentSections = current.visibleSections;
      const isVisible = currentSections.includes(section);
      const newSections = isVisible
        ? currentSections.filter(s => s !== section)
        : [...currentSections, section];
      const updated = { ...current, visibleSections: newSections };
      this.persist(updated);
      return updated;
    });
  }

  /** Sets the visibility of a section explicitly. */
  setSectionVisible(section: HomeSectionKey, visible: boolean): void {
    this.preferencesSignal.update(current => {
      const currentSections = current.visibleSections;
      const isVisible = currentSections.includes(section);
      if (isVisible === visible) return current;
      const newSections = visible
        ? [...currentSections, section]
        : currentSections.filter(s => s !== section);
      const updated = { ...current, visibleSections: newSections };
      this.persist(updated);
      return updated;
    });
  }

  /** Updates the max rows for attendance. */
  setAttendanceMaxRows(maxRows: number): void {
    this.preferencesSignal.update(current => {
      const updated = { ...current, attendanceMaxRows: Math.max(1, Math.min(20, maxRows)) };
      this.persist(updated);
      return updated;
    });
  }

  /** Updates the max rows for attempts. */
  setAttemptsMaxRows(maxRows: number): void {
    this.preferencesSignal.update(current => {
      const updated = { ...current, attemptsMaxRows: Math.max(1, Math.min(20, maxRows)) };
      this.persist(updated);
      return updated;
    });
  }

  /** Resets to defaults. */
  reset(): void {
    this.preferencesSignal.set(DEFAULT_DASHBOARD_PREFERENCES);
    this.persist(DEFAULT_DASHBOARD_PREFERENCES);
  }
}
