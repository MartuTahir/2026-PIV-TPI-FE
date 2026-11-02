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

interface NavTab {
  id: string;
  /** i18n key of the tab label. */
  label: string;
  path: string;
  icon: GenericIconName;
  exact?: boolean;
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
        @if (isSticky() && courseName()) {
          <div class="nav-course-identity">
            <span class="nav-course-name" [title]="courseName()">{{ courseName() }}</span>
            <span class="nav-separator" aria-hidden="true">|</span>
          </div>
        }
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
    /* Sticks right below the shell topbar and one level under it: the topbar is sticky at
       --z-sticky too, and painting the tabs on top hid its account menu behind them. */
    :host {
      display: block;
      position: sticky;
      top: var(--shell-header-height, 3.5rem);
      z-index: calc(var(--z-sticky) - 1);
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

    .nav-course-identity {
      display: inline-flex;
      align-items: center;
      gap: 0.75rem;
      margin-right: 0.75rem;
      flex-shrink: 0;
      animation: nav-fade-in 0.18s ease-out;
    }

    @keyframes nav-fade-in {
      from {
        opacity: 0;
        transform: translateX(-4px);
      }
      to {
        opacity: 1;
        transform: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .nav-course-identity {
        animation: none;
      }
    }

    .nav-course-name {
      font-weight: 700;
      font-size: var(--fs-small);
      color: var(--tpi-text);
      max-width: 18rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .nav-separator {
      color: var(--tpi-border);
      font-size: var(--fs-small);
      user-select: none;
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
  readonly courseName = input<string>('');
  readonly isSticky = input<boolean>(false);
  readonly canWrite = input<boolean>(true);
  readonly isStudent = input<boolean>(false);
  readonly aiEnabled = input<boolean>(false);
  /** Tabs the member's pack cannot open (their endpoints would answer 403). */
  readonly hiddenTabs = input<readonly string[]>([]);
  readonly isArchived = input<boolean>(false);
  /** Whether the user can read the summary tab; off until the layout knows the membership. */
  readonly canViewDashboard = input<boolean>(false);
  /** Whether the user may read attempt evidence, which the integrity board is made of. */
  readonly canViewIntegrity = input<boolean>(false);

  /** The course content: the first tab of both the professor and the student navigation. */
  private readonly generalTab: NavTab = {
    id: 'general',
    label: 'courses.nav.general',
    path: 'general',
    icon: 'folder',
    exact: true,
  };

  private readonly allNavTabs: NavTab[] = [
    this.generalTab,
    { id: 'dashboard', label: 'courses.nav.dashboard', path: 'dashboard', icon: 'home' },
    {
      id: 'participants',
      label: 'courses.nav.participants',
      path: 'participants',
      icon: 'user',
    },
    { id: 'attendance', label: 'courses.nav.attendance', path: 'attendance', icon: 'check' },
    { id: 'grades', label: 'courses.nav.grades', path: 'grades', icon: 'star' },
    { id: 'integrity', label: 'courses.nav.integrity', path: 'integrity', icon: 'eye' },
    { id: 'community', label: 'courses.nav.community', path: 'community', icon: 'chat' },
    { id: 'market', label: 'courses.nav.market', path: 'market', icon: 'bag' },
    {
      id: 'ai-consumption',
      label: 'courses.nav.aiConsumption',
      path: 'ai-consumption/providers',
      icon: 'star',
    },
  ];

  /** Tabs a student sees, including their course market after progress. */
  private readonly studentNavTabs: NavTab[] = [
    this.generalTab,
    {
      id: 'progress',
      label: 'courses.nav.myProgress',
      path: 'progress',
      icon: 'map',
    },
    { id: 'market', label: 'courses.nav.market', path: 'market', icon: 'bag' },
    {
      id: 'my-attempts',
      label: 'courses.nav.myAttempts',
      path: 'my-attempts',
      icon: 'clock',
    },
    {
      id: 'my-attendance',
      label: 'courses.nav.attendance',
      path: 'my-attendance',
      icon: 'check',
    },
    {
      id: 'community',
      label: 'courses.nav.community',
      path: 'community',
      icon: 'chat',
    },
    {
      id: 'wellbeing',
      label: 'courses.nav.wellbeing',
      path: 'wellbeing',
      icon: 'heart',
    },
  ];

  readonly navTabs = computed(() => {
    const hidden = this.hiddenTabs();
    if (this.isStudent()) {
      return this.studentNavTabs.filter(tab => !hidden.includes(tab.id));
    }
    return this.allNavTabs.filter(
      tab =>
        !hidden.includes(tab.id) &&
        (tab.id !== 'dashboard' || this.canViewDashboard()) &&
        (tab.id !== 'integrity' || this.canViewIntegrity()) &&
        (tab.id !== 'market' || (this.canWrite() && !this.isArchived())),
    );
  });
}
