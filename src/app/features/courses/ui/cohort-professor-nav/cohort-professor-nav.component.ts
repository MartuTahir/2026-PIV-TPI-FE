import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { GenericIcon, GenericIconName } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

interface NavTab {
  id: string;
  /** i18n key of the tab label. */
  label: string;
  path: string;
  icon: GenericIconName;
  isGroupIcon?: boolean;
  /** Drawn inline because the kit has no such icon. */
  isGearIcon?: boolean;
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
            <li role="none" class="nav-item">
              <a
                class="nav-link"
                role="menuitem"
                [routerLink]="['/courses', cohortId(), tab.path]"
                routerLinkActive="active"
                ariaCurrentWhenActive="page"
                [routerLinkActiveOptions]="{ exact: tab.exact ?? false }"
                [attr.aria-label]="tab.label | t"
              >
                @if (tab.isGroupIcon) {
                  <span class="group-icon" aria-hidden="true">
                    <generic-icon name="user" [size]="15" label="" />
                    <generic-icon name="user" [size]="12" label="" />
                  </span>
                } @else if (tab.isGearIcon) {
                  <svg
                    class="gear-icon"
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <circle cx="12" cy="12" r="3" />
                    <path
                      d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
                    />
                  </svg>
                } @else {
                  <generic-icon [name]="tab.icon" [size]="16" [label]="tab.label | t" />
                }
                <span class="nav-label">{{ tab.label | t }}</span>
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
      font-weight: 600;
    }

    .gear-icon {
      flex: none;
    }

    .nav-label {
      display: inline-block;
    }

    .group-icon {
      display: inline-flex;
      align-items: flex-end;
    }

    .group-icon generic-icon + generic-icon {
      margin-left: -0.25rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortProfessorNavComponent {
  readonly cohortId = input.required<string>();
  readonly courseName = input<string>('');
  readonly isSticky = input<boolean>(false);
  readonly canWrite = input<boolean>(true);
  readonly isStudent = input<boolean>(false);
  readonly aiEnabled = input<boolean>(false);
  /** Tabs the member's pack cannot open (their endpoints would answer 403). */
  readonly hiddenTabs = input<readonly string[]>([]);

  private readonly allNavTabs: NavTab[] = [
    { id: 'general', label: 'courses.nav.general', path: 'general', icon: 'folder', exact: true },
    {
      id: 'participants',
      label: 'courses.nav.participants',
      path: 'participants',
      icon: 'user',
    },
    {
      id: 'groups',
      label: 'courses.nav.groups',
      path: 'groups',
      icon: 'user',
      isGroupIcon: true,
    },
    { id: 'attendance', label: 'courses.nav.attendance', path: 'attendance', icon: 'check' },
    { id: 'grades', label: 'courses.nav.grades', path: 'grades', icon: 'star' },
    // HU111: the professor's question bank of this course.
    { id: 'question-bank', label: 'courses.nav.questionBank', path: 'question-bank', icon: 'quiz' },
    {
      id: 'settings',
      label: 'courses.nav.settings',
      path: 'settings',
      icon: 'sliders',
      isGearIcon: true,
    },
    {
      id: 'ai-consumption',
      label: 'courses.nav.aiConsumption',
      path: 'ai-consumption',
      icon: 'star',
    },
    {
      id: 'parameters',
      label: 'courses.nav.parameters',
      path: 'parameters',
      icon: 'sliders',
    },
  ];

  /** Tabs a student sees: course content, their progress, attempts and attendance. */
  private readonly studentNavTabs: NavTab[] = [
    this.allNavTabs[0],
    {
      id: 'progress',
      label: 'courses.nav.myProgress',
      path: 'progress',
      icon: 'map',
    },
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
  ];

  readonly navTabs = computed(() => {
    const hidden = this.hiddenTabs();
    if (this.isStudent()) {
      return this.studentNavTabs.filter(tab => !hidden.includes(tab.id));
    }
    return this.allNavTabs.filter(
      tab => !hidden.includes(tab.id) && (tab.id !== 'ai-consumption' || this.aiEnabled()),
    );
  });
}
