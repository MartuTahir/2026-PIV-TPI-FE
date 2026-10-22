import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { GenericButtonStyle, GenericCallout, GenericSkeleton, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import { COURSES_HELP_TOPICS } from '../../../help-topics';

interface AttendanceTab {
  /** i18n key of the label. */
  label: string;
  /** Path relative to the attendance route. */
  path: string;
  exact: boolean;
}

/**
 * Shell of the attendance module: title, inner navigation and the settings every screen shares.
 * Mounted under the cohort layout, which already checked the user teaches in the cohort.
 */
@Component({
  selector: 'app-attendance-layout-page',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    GenericButtonStyle,
    GenericCallout,
    GenericSkeleton,
    GenericTitle,
    HelpHintComponent,
    TPipe,
  ],
  providers: [AttendanceSettingsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="attendance">
      <header class="page-header">
        <div class="title-row">
          <generic-title [level]="2">{{ 'courses.attendance.title' | t }}</generic-title>
          <app-help-hint [topic]="help.attendancePercent" />
        </div>
        <nav class="tabs" [attr.aria-label]="'courses.attendance.nav.aria' | t">
          @for (tab of tabs; track tab.path) {
            <a
              genericButton
              variant="quiet"
              size="sm"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              [routerLinkActiveOptions]="{ exact: tab.exact }"
              [routerLink]="tabLink(tab)"
            >
              {{ tab.label | t }}
            </a>
          }
        </nav>
      </header>

      @if (!canWrite()) {
        <generic-callout tone="info" [title]="'courses.attendance.readOnly.title' | t">
          <p>
            {{
              (isArchived()
                ? 'courses.attendance.readOnly.archived'
                : 'courses.attendance.readOnly.role'
              ) | t
            }}
          </p>
        </generic-callout>
      }

      @let loadingSettings = store.isLoading() && !store.settings();
      <p class="tpi-sr-only" role="status">
        {{ loadingSettings ? ('courses.attendance.loading' | t) : '' }}
      </p>
      @if (store.isLoading() && !store.settings()) {
        <div class="loading">
          <generic-skeleton variant="card" aria-hidden="true" />
        </div>
      } @else if (store.hasError()) {
        <generic-callout tone="danger" [title]="'courses.attendance.loadError.title' | t">
          <p>{{ 'courses.attendance.loadError.body' | t }}</p>
        </generic-callout>
      } @else {
        <router-outlet />
      }
    </section>
  `,
  styles: `
    .loading {
      display: grid;
    }

    :host {
      display: block;
    }

    .attendance {
      display: flex;
      flex-direction: column;
      gap: var(--page-gap);
    }

    .page-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .title-row {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      gap: var(--space-1);
      min-width: 0;
    }

    .tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .tabs a.active {
      background: var(--bg-surface-alt);
      box-shadow: inset 0 0 0 2px var(--accent-primary);
    }
  `,
})
export class AttendanceLayoutPageComponent {
  protected readonly store = inject(AttendanceSettingsStore);
  private readonly facade = inject(CohortContextFacade);

  /** Cohort bound from the route; the facade covers a router that does not inherit params. */
  readonly cohortId = input<string>();

  protected readonly canWrite = this.facade.canWrite;
  protected readonly isArchived = this.facade.isArchived;
  /** Help of the attendance percentage, beside the title every attendance tab shares. */
  protected readonly help = COURSES_HELP_TOPICS;

  protected readonly activeCohortId = computed(() => this.cohortId() ?? this.facade.cohort()?.id);

  protected readonly tabs: readonly AttendanceTab[] = [
    { label: 'courses.attendance.nav.take', path: '', exact: true },
    { label: 'courses.attendance.nav.history', path: 'history', exact: false },
    { label: 'courses.attendance.nav.ranking', path: 'ranking', exact: false },
    { label: 'courses.attendance.nav.settings', path: 'settings', exact: false },
  ];

  protected tabLink(tab: AttendanceTab): string[] {
    const base = ['/courses', this.activeCohortId() ?? '', 'attendance'];
    return tab.path ? [...base, tab.path] : base;
  }

  constructor() {
    effect(() => this.store.cohortId.set(this.activeCohortId()));
  }
}
