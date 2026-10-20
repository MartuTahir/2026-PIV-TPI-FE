import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { GenericButtonStyle, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';

interface StudentAttendanceTab {
  /** i18n key of the label. */
  label: string;
  /** Path relative to the student attendance route. */
  path: string;
  exact: boolean;
}

/**
 * Shell of the attendance of a student: the title and the sections they can open, read only. It
 * does not read the settings of the cohort, which belong to the teaching staff.
 */
@Component({
  selector: 'app-attendance-student-layout-page',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, GenericButtonStyle, GenericTitle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="attendance">
      <header class="page-header">
        <generic-title [level]="1">{{ 'courses.attendance.mine.title' | t }}</generic-title>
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

      <router-outlet />
    </section>
  `,
  styles: `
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
export class AttendanceStudentLayoutPageComponent {
  private readonly facade = inject(CohortContextFacade);

  /** Cohort bound from the route; the facade covers a router that does not inherit params. */
  readonly cohortId = input<string>();

  protected readonly activeCohortId = computed(() => this.cohortId() ?? this.facade.cohort()?.id);

  protected readonly tabs: readonly StudentAttendanceTab[] = [
    { label: 'courses.attendance.studentNav.mine', path: '', exact: true },
    { label: 'courses.attendance.nav.ranking', path: 'ranking', exact: false },
  ];

  protected tabLink(tab: StudentAttendanceTab): string[] {
    const base = ['/courses', this.activeCohortId() ?? '', 'my-attendance'];
    return tab.path ? [...base, tab.path] : base;
  }
}
