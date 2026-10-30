import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericNavTabLink,
  type GenericNavTabItem,
  GenericNavTabs,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { CourseTabHeaderComponent } from '../../../../../shared/ui/course-tab-header/course-tab-header.component';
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
    CourseTabHeaderComponent,
    ErrorStateComponent,
    GenericButtonStyle,
    GenericCallout,
    GenericNavTabLink,
    GenericNavTabs,
    GenericSkeleton,
    HelpHintComponent,
    TPipe,
  ],
  providers: [AttendanceSettingsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="attendance">
      <!-- "Tomar asistencia" does something, so it is the header action; the other entries change
           the view, so they are tabs under the header. -->
      <app-course-tab-header
        [heading]="'courses.attendance.title' | t"
        [description]="'courses.attendance.description' | t"
      >
        <app-help-hint titleExtra [topic]="help.attendancePercent" />
        <a
          actions
          genericButton
          variant="primary"
          size="sm"
          routerLinkActive
          ariaCurrentWhenActive="page"
          [routerLinkActiveOptions]="{ exact: true }"
          [routerLink]="tabLink(takeTab)"
        >
          {{ takeTab.label | t }}
        </a>
        <generic-nav-tabs [items]="navItems()" [navLabel]="'courses.attendance.nav.aria' | t">
          <ng-template genericNavTabLink let-item>
            <a
              class="tpi-tab"
              [routerLink]="item.href"
              routerLinkActive
              #active="routerLinkActive"
              [attr.aria-current]="active.isActive ? 'page' : null"
            >
              {{ item.label }}
            </a>
          </ng-template>
        </generic-nav-tabs>
      </app-course-tab-header>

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
        <app-error-state
          [title]="'courses.attendance.loadError.title' | t"
          [description]="'courses.attendance.loadError.body' | t"
          [retryLabel]="'common.actions.retry' | t"
          (retry)="store.reload()"
        />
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
  `,
})
export class AttendanceLayoutPageComponent {
  protected readonly store = inject(AttendanceSettingsStore);
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);

  /** Cohort bound from the route; the facade covers a router that does not inherit params. */
  readonly cohortId = input<string>();

  protected readonly canWrite = this.facade.canWrite;
  protected readonly isArchived = this.facade.isArchived;
  /** Help of the attendance percentage, beside the title every attendance tab shares. */
  protected readonly help = COURSES_HELP_TOPICS;

  protected readonly activeCohortId = computed(() => this.cohortId() ?? this.facade.cohort()?.id);

  /** The header action: taking attendance is the attendance route itself. */
  protected readonly takeTab: AttendanceTab = {
    label: 'courses.attendance.nav.take',
    path: '',
    exact: true,
  };

  /** Views of the module, shown as tabs under the header. */
  protected readonly tabs: readonly AttendanceTab[] = [
    { label: 'courses.attendance.nav.history', path: 'history', exact: false },
    { label: 'courses.attendance.nav.ranking', path: 'ranking', exact: false },
    { label: 'courses.attendance.nav.settings', path: 'settings', exact: false },
  ];

  protected readonly navItems = computed<GenericNavTabItem[]>(() => {
    this.i18n.lang();
    return this.tabs.map(tab => ({
      id: tab.path,
      label: this.i18n.t(tab.label),
      href: this.tabLink(tab).join('/'),
    }));
  });

  protected tabLink(tab: AttendanceTab): string[] {
    const base = ['/courses', this.activeCohortId() ?? '', 'attendance'];
    return tab.path ? [...base, tab.path] : base;
  }

  constructor() {
    effect(() => this.store.cohortId.set(this.activeCohortId()));
  }
}
