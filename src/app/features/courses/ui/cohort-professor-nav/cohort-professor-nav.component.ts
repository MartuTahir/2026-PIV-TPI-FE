import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import { GenericIcon, GenericIconName } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../core/organization/organization-route.util';

interface NavTab {
  id: string;
  /** i18n key of the tab label. */
  label: string;
  path: string;
  icon: GenericIconName;
  exact?: boolean;
}

/** The course content: the first tab of both the professor and the student navigation. */
const GENERAL_TAB: NavTab = {
  id: 'general',
  label: 'courses.nav.general',
  path: 'general',
  icon: 'folder',
  exact: true,
};

/**
 * The professor's tabs: the course, what they run every week (grades, attendance), the ranking
 * and the community. The summary is gone (it repeated these tabs); the market, participants,
 * question bank and settings live in the "Administrar curso" menu.
 */
export const PROFESSOR_COURSE_TABS: readonly NavTab[] = [
  GENERAL_TAB,
  { id: 'grades', label: 'courses.nav.grades', path: 'grades', icon: 'check' },
  { id: 'integrity', label: 'courses.nav.integrity', path: 'integrity', icon: 'eye' },
  { id: 'attendance', label: 'courses.nav.attendance', path: 'attendance', icon: 'calendar' },
  { id: 'ranking', label: 'courses.nav.ranking', path: 'ranking', icon: 'star' },
  { id: 'community', label: 'courses.nav.community', path: 'community', icon: 'chat' },
];

/** Tabs a student sees: course content, their progress, attempts and attendance. */
export const STUDENT_COURSE_TABS: readonly NavTab[] = [
  GENERAL_TAB,
  { id: 'progress', label: 'courses.nav.myProgress', path: 'progress', icon: 'map' },
  { id: 'ranking', label: 'courses.nav.ranking', path: 'ranking', icon: 'star' },
  { id: 'market', label: 'courses.nav.market', path: 'market', icon: 'bag' },
  { id: 'community', label: 'courses.nav.community', path: 'community', icon: 'chat' },
];

/**
 * Presentational navigation bar for the professor and student cohort layout.
 * Keyboard accessible, with semantic navigation links and active route highlighting.
 */
@Component({
  selector: 'app-cohort-professor-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, GenericIcon, TPipe],
  template: `
    <nav class="cohort-nav" [attr.aria-label]="'courses.nav.aria' | t">
      <div class="nav-container">
        <ul class="nav-list" role="menubar">
          @for (tab of navTabs(); track tab.id) {
            <li
              role="none"
              class="nav-item"
              routerLinkActive
              #activeLink="routerLinkActive"
              [routerLinkActiveOptions]="{ exact: tab.exact ?? false }"
            >
              <a
                class="nav-link"
                role="menuitem"
                [routerLink]="[coursesPath, cohortId(), tab.path]"
                routerLinkActive="active"
                ariaCurrentWhenActive="page"
                [routerLinkActiveOptions]="{ exact: tab.exact ?? false }"
                [attr.aria-label]="tab.label | t"
              >
                <generic-icon [name]="tab.icon" [size]="16" [label]="tab.label | t" />
                @if (tab.id === 'ai-consumption') {
                  <span
                    class="ai-status"
                    [class.ai-enabled]="aiEnabled()"
                    [class.ai-disabled]="!aiEnabled()"
                  >
                    <span class="ai-dot" aria-hidden="true"></span>
                    {{ tab.label | t }}
                  </span>
                } @else {
                  <span class="nav-label">{{ tab.label | t }}</span>
                }
              </a>
            </li>
          }
        </ul>
      </div>
    </nav>
  `,
  styles: `
    :host {
      display: block;
      background: var(--tpi-surface);
      border-bottom: 2px solid var(--tpi-border);
      box-shadow: 0 2px 4px rgb(0 0 0 / 6%);
    }

    .cohort-nav {
      width: 100%;
      max-width: 100%;
      margin: 0;
      padding: 0 var(--space-5);
    }

    /* The row scrolls sideways, which clips what hangs out of it: the room below keeps the whole
       underline of the active tab (it overlaps the line of the bar by 2px). */
    .nav-container {
      display: flex;
      justify-content: safe center;
      align-items: center;
      padding-bottom: 2px;
      overflow-x: auto;
      scrollbar-width: none;
    }

    .nav-container::-webkit-scrollbar {
      display: none;
    }

    .nav-list {
      display: flex;
      align-items: center;
      gap: var(--space-6);
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .nav-item {
      display: inline-block;
    }

    .nav-link {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.85rem 2px;
      /* Inactive tabs stay readable on the dark bar; only the active one takes the accent. */
      color: color-mix(in srgb, var(--tpi-text) 78%, transparent);
      text-decoration: none;
      font-size: var(--fs-body);
      font-weight: 500;
      border-bottom: 3px solid transparent;
      margin-bottom: -2px;
      transition:
        color 0.15s ease,
        border-color 0.15s ease;
      white-space: nowrap;
    }

    /* A neutral underline on hover, so a hovered tab never looks like the active one. */
    .nav-link:hover {
      color: var(--tpi-text);
      border-bottom-color: var(--tpi-border);
    }

    .nav-link:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
      border-radius: 4px;
    }

    .nav-link.active {
      color: var(--tpi-primary);
      border-bottom-color: var(--tpi-primary);
      font-weight: 600;
    }

    .ai-status {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }

    .ai-enabled {
      color: var(--tpi-success);
    }

    .ai-disabled {
      color: var(--tpi-danger);
    }

    .ai-dot {
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
      background: currentColor;
      flex-shrink: 0;
    }

    .nav-label {
      display: inline-block;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortProfessorNavComponent {
  readonly cohortId = input.required<string>();
  /** `/courses` inside the active organization, so routerLinkActive matches the scoped URL. */
  protected readonly coursesPath = scopeOrganizationPath(
    organizationPathPrefix(inject(Router).url),
    '/courses',
  );
  readonly isStudent = input<boolean>(false);
  readonly aiEnabled = input<boolean>(false);
  /** Tabs the member's pack cannot open (their endpoints would answer 403). */
  readonly hiddenTabs = input<readonly string[]>([]);
  /** Whether the user may read attempt evidence, which the integrity board is made of. */
  readonly canViewIntegrity = input<boolean>(false);

  readonly navTabs = computed(() => {
    const hidden = this.hiddenTabs();
    if (this.isStudent()) {
      return STUDENT_COURSE_TABS.filter(tab => !hidden.includes(tab.id));
    }
    return PROFESSOR_COURSE_TABS.filter(
      tab => !hidden.includes(tab.id) && (tab.id !== 'integrity' || this.canViewIntegrity()),
    );
  });
}
