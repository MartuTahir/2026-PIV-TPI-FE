import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

import { GenericIcon, GenericIconName } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
  stripOrganizationRoutePrefix,
} from '../../../../core/organization/organization-route.util';

export interface NavTab {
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

/** Every tab a professor can get; `navTabs` applies the pack and the cohort state. */
export const PROFESSOR_COURSE_TABS: readonly NavTab[] = [
  GENERAL_TAB,
  { id: 'dashboard', label: 'courses.nav.dashboard', path: 'dashboard', icon: 'home' },
  {
    id: 'teacher-panel',
    label: 'courses.nav.teacherPanel',
    path: 'teacher-panel',
    icon: 'trending-up',
  },
  {
    id: 'participants',
    label: 'courses.nav.participants',
    path: 'participants',
    icon: 'user',
  },
  { id: 'attendance', label: 'courses.nav.attendance', path: 'attendance', icon: 'check' },
  { id: 'grades', label: 'courses.nav.grades', path: 'grades', icon: 'star' },
  {
    id: 'review-queue',
    label: 'courses.nav.reviewQueue',
    path: 'review-queue',
    icon: 'search',
  },
  { id: 'ranking', label: 'courses.nav.ranking', path: 'ranking', icon: 'star' },
  { id: 'community', label: 'courses.nav.community', path: 'community', icon: 'chat' },
  // The staff's tab holds the shop and the movements of the course, so it is named Economía.
  { id: 'market', label: 'courses.nav.economy', path: 'market', icon: 'bag' },
  {
    id: 'ai-consumption',
    label: 'courses.nav.aiConsumption',
    path: 'ai-consumption/providers',
    icon: 'bot',
  },
];

/** Tabs a student sees: Mi progreso holds their attempts, attendance and wellbeing. */
export const STUDENT_COURSE_TABS: readonly NavTab[] = [
  GENERAL_TAB,
  { id: 'progress', label: 'courses.nav.myProgress', path: 'progress', icon: 'map' },
  { id: 'ranking', label: 'courses.nav.ranking', path: 'ranking', icon: 'star' },
  { id: 'market', label: 'courses.nav.market', path: 'market', icon: 'bag' },
  { id: 'community', label: 'courses.nav.community', path: 'community', icon: 'chat' },
];

/** The student's notebook (llm-service): between the course content and Mi progreso. */
const NOTEBOOK_TAB: NavTab = {
  id: 'notebook',
  label: 'courses.nav.myNotebook',
  path: 'notebook',
  icon: 'book',
};

/** Puts the notebook right after "General", where the student starts reading the course. */
function withNotebookTab(tabs: readonly NavTab[]): NavTab[] {
  const general = tabs.findIndex(tab => tab.id === GENERAL_TAB.id);
  return [...tabs.slice(0, general + 1), NOTEBOOK_TAB, ...tabs.slice(general + 1)];
}

/** The student's AI credits: only listed in a course with AI enabled (see studentCourseTabs). */
const MY_AI_CREDITS_TAB: NavTab = {
  id: 'my-ai-credits',
  label: 'courses.nav.myAiCredits',
  path: 'my-ai-credits',
  icon: 'star',
};

/** Ordered navigation tabs visible to a student in a course, filtered by permissions. */
export function studentCourseTabs(aiEnabled: boolean, hiddenTabs: readonly string[]): NavTab[] {
  // The student's AI credits and notebook exist only in a course with AI enabled, so the tabs
  // join here and not in STUDENT_COURSE_TABS, which the quick search offers for every course.
  const tabs = aiEnabled
    ? [...withNotebookTab(STUDENT_COURSE_TABS), MY_AI_CREDITS_TAB]
    : STUDENT_COURSE_TABS;
  return tabs.filter(tab => !hiddenTabs.includes(tab.id));
}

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
                [routerLink]="tabLink(tab)"
                [class.active]="tab.id === 'ai-consumption' ? aiAreaActive() : activeLink.isActive"
                [attr.aria-current]="
                  (tab.id === 'ai-consumption' ? aiAreaActive() : activeLink.isActive)
                    ? 'page'
                    : null
                "
                [attr.aria-label]="
                  (tab.id === 'ai-consumption'
                    ? aiEnabled()
                      ? 'courses.settings.aiEnabled'
                      : 'courses.settings.aiDisabled'
                    : tab.label
                  ) | t
                "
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
      padding: 0 2rem;
    }

    /* The row scrolls sideways, which clips what hangs out of it: the room below keeps the whole
       underline of the active tab (it overlaps the line of the bar by 2px). */
    .nav-container {
      display: flex;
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
      gap: 0.5rem;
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
      padding: 0.85rem 1rem;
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
      font-weight: 700;
      background: color-mix(in srgb, var(--tpi-primary) 8%, transparent);
      border-radius: var(--radius-sm, 4px) var(--radius-sm, 4px) 0 0;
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
  private readonly router = inject(Router);
  private readonly navigation = toSignal(
    this.router.events.pipe(filter(event => event instanceof NavigationEnd)),
  );
  protected readonly scopedRoot = computed(() => {
    this.navigation();
    const prefix = organizationPathPrefix(this.router.url);
    return scopeOrganizationPath(prefix, '/courses');
  });

  protected tabLink(tab: NavTab): string[] {
    const root = this.scopedRoot();
    return tab.id === 'ai-consumption'
      ? [root, this.cohortId(), 'ai-consumption', 'providers']
      : [root, this.cohortId(), tab.path];
  }

  readonly aiAreaActive = computed(() => {
    this.navigation();
    const url = stripOrganizationRoutePrefix(this.router.url);
    return url.startsWith(`/courses/${this.cohortId()}/ai-consumption`);
  });
  readonly cohortId = input.required<string>();
  readonly canWrite = input<boolean>(true);
  readonly isStudent = input<boolean>(false);
  readonly aiEnabled = input<boolean>(false);
  /** Tabs the member's pack cannot open (their endpoints would answer 403). */
  readonly hiddenTabs = input<readonly string[]>([]);
  readonly isArchived = input<boolean>(false);
  /** Whether the user can read the summary tab; off until the layout knows the membership. */
  readonly canViewDashboard = input<boolean>(false);
  /** Whether the user holds the code of the teacher panel; off hides its tab. */
  readonly canViewTeacherPanel = input<boolean>(false);
  /** Whether the user can read attempt evidence: the capability the review queue route asks for. */
  readonly canViewAttemptEvidence = input<boolean>(false);
  readonly navTabs = computed(() => {
    const hidden = this.hiddenTabs();
    if (this.isStudent()) {
      return studentCourseTabs(this.aiEnabled(), hidden);
    }
    return PROFESSOR_COURSE_TABS.filter(
      tab =>
        !hidden.includes(tab.id) &&
        (tab.id !== 'dashboard' || this.canViewDashboard()) &&
        (tab.id !== 'teacher-panel' || this.canViewTeacherPanel()) &&
        (tab.id !== 'review-queue' || this.canViewAttemptEvidence()) &&
        (tab.id !== 'market' || (this.canWrite() && !this.isArchived())),
    );
  });
}
