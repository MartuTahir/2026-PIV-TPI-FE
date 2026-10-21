import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { DashboardPreferencesService } from '../../data-access/dashboard-preferences.service';
import { HomeSectionKey } from '../../data-access/dashboard-preferences.models';

/** UI component for the student to configure their dashboard sections. */
@Component({
  selector: 'app-dashboard-preferences',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericCard, GenericSegmented, GenericSwitch, TPipe],
  template: `
    <generic-card padding="md">
      <h3 class="prefs-title">{{ 'dashboard.preferences.title' | t }}</h3>
      <p class="prefs-description">{{ 'dashboard.preferences.description' | t }}</p>

      <div class="prefs-sections">
        @for (section of sections(); track section.key) {
          <div class="pref-row">
            <div class="pref-info">
              <span class="pref-name">{{ section.label }}</span>
              <span class="pref-desc">{{ section.description }}</span>
            </div>
            <generic-switch
              [checked]="isSectionVisible(section.key)"
              (change)="toggleSection(section.key, $event)"
              [attr.aria-label]="section.label"
            />
          </div>
        }
      </div>

      <div class="prefs-divider"></div>

      <div class="prefs-rows">
        <div class="pref-row">
          <div class="pref-info">
            <span class="pref-name">{{ 'dashboard.preferences.attendanceRows' | t }}</span>
            <span class="pref-desc">{{ 'dashboard.preferences.attendanceRowsDesc' | t }}</span>
          </div>
          <div class="pref-control">
            <generic-segmented
              size="sm"
              [options]="rowOptions()"
              [value]="prefs().attendanceMaxRows"
              (valueChange)="setAttendanceRows($event)"
            />
          </div>
        </div>

        <div class="pref-row">
          <div class="pref-info">
            <span class="pref-name">{{ 'dashboard.preferences.attemptsRows' | t }}</span>
            <span class="pref-desc">{{ 'dashboard.preferences.attemptsRowsDesc' | t }}</span>
          </div>
          <div class="pref-control">
            <generic-segmented
              size="sm"
              [options]="rowOptions()"
              [value]="prefs().attemptsMaxRows"
              (valueChange)="setAttemptsRows($event)"
            />
          </div>
        </div>
      </div>

      <div class="prefs-actions">
        <generic-button variant="ghost" size="sm" (click)="reset()">
          {{ 'dashboard.preferences.reset' | t }}
        </generic-button>
      </div>
    </generic-card>
  `,
  styles: `
    :host {
      display: block;
    }

    .prefs-title {
      margin: 0 0 var(--space-1);
      font-size: var(--fs-lg);
      font-weight: 700;
      color: var(--tpi-text);
    }

    .prefs-description {
      margin: 0 0 var(--space-4);
      font-size: var(--fs-base);
      color: var(--tpi-text-secondary);
    }

    .prefs-sections {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      margin-bottom: var(--space-4);
    }

    .pref-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
    }

    .pref-info {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      min-width: 0;
    }

    .pref-name {
      font-size: var(--fs-base);
      font-weight: 500;
      color: var(--tpi-text);
    }

    .pref-desc {
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
    }

    .pref-control {
      flex-shrink: 0;
    }

    .prefs-divider {
      height: 1px;
      background: var(--tpi-border);
      margin: var(--space-4) 0;
    }

    .prefs-rows {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      margin-bottom: var(--space-4);
    }

    .prefs-actions {
      display: flex;
      justify-content: flex-end;
    }

    @media (width <= 560px) {
      .pref-row {
        flex-direction: column;
        align-items: flex-start;
      }

      .pref-control {
        width: 100%;
      }

      .pref-control ::ng-deep generic-segmented {
        width: 100%;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPreferencesComponent {
  private readonly prefsService = inject(DashboardPreferencesService);

  readonly prefs = this.prefsService.preferences;

  protected readonly sections = computed<
    { key: HomeSectionKey; label: string; description: string }[]
  >(() => [
    {
      key: 'attendance',
      label: this.t('dashboard.preferences.sections.attendance'),
      description: this.t('dashboard.preferences.sections.attendanceDesc'),
    },
    {
      key: 'attempts',
      label: this.t('dashboard.preferences.sections.attempts'),
      description: this.t('dashboard.preferences.sections.attemptsDesc'),
    },
    {
      key: 'recentCourses',
      label: this.t('dashboard.preferences.sections.recentCourses'),
      description: this.t('dashboard.preferences.sections.recentCoursesDesc'),
    },
  ]);

  protected readonly rowOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 2, label: '2' },
    { value: 3, label: '3' },
    { value: 4, label: '4' },
    { value: 5, label: '5' },
    { value: 6, label: '6' },
    { value: 8, label: '8' },
  ]);

  private t(key: string): string {
    return key;
  }

  protected isSectionVisible(key: HomeSectionKey): boolean {
    return this.prefsService.visibleSections().includes(key);
  }

  protected toggleSection(key: HomeSectionKey, visible: boolean): void {
    this.prefsService.setSectionVisible(key, visible);
  }

  protected setAttendanceRows(value: number): void {
    this.prefsService.setAttendanceMaxRows(value);
  }

  protected setAttemptsRows(value: number): void {
    this.prefsService.setAttemptsMaxRows(value);
  }

  protected reset(): void {
    this.prefsService.reset();
  }
}
