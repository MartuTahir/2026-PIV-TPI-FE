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
        <ul class="nav-list" role="menubar">
          @for (tab of navTabs(); track tab.id) {
            <li role="none" class="nav-item">
              <a
                class="nav-link"
                role="menuitem"
                [routerLink]="['/courses', cohortId(), tab.path]"
                routerLinkActive="active"
                [routerLinkActiveOptions]="{ exact: tab.exact ?? false }"
                [attr.aria-label]="tab.label | t"
              >
                @if (tab.isGroupIcon) {
                  <span class="group-icon" aria-hidden="true">
                    <generic-icon name="user" [size]="15" label="" />
                    <generic-icon name="user" [size]="12" label="" />
                  </span>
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
    :host {
      display: block;
      background: var(--tpi-surface);
      border-bottom: 2px solid var(--tpi-border);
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
      color: var(--tpi-text-secondary);
      text-decoration: none;
      font-size: 0.875rem;
      font-weight: 500;
      border-bottom: 3px solid transparent;
      margin-bottom: -2px;
      transition:
        color 0.15s ease,
        border-color 0.15s ease;
      white-space: nowrap;
    }

    .nav-link:hover {
      color: var(--tpi-text);
      border-bottom-color: var(--tpi-primary);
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
  readonly canWrite = input<boolean>(true);
  readonly isStudent = input<boolean>(false);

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
    { id: 'settings', label: 'courses.nav.settings', path: 'settings', icon: 'lock' },
  ];

  /** Tabs a student sees: course content, their attempts and their attendance. */
  private readonly studentNavTabs: NavTab[] = [
    this.allNavTabs[0],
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
    if (this.isStudent()) {
      return this.studentNavTabs;
    }
    return this.allNavTabs;
  });
}
