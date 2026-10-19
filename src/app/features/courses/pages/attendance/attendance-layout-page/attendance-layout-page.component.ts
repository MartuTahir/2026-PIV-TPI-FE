import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { GenericButtonStyle, GenericCallout, GenericSkeleton, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';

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
    TPipe,
  ],
  providers: [AttendanceSettingsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="attendance">
      <header class="page-header">
        <generic-title [level]="1">{{ 'courses.attendance.title' | t }}</generic-title>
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

      @if (store.isLoading() && !store.settings()) {
        <generic-skeleton variant="card" />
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
    :host {
      display: block;
      padding: 1rem 0;
    }

    .attendance {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .page-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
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
