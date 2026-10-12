import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { GenericIcon, GenericIconName } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
interface NavTab {
  id: string;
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
  imports: [TPipe, RouterLink, RouterLinkActive, GenericIcon],
  template: `
    <nav class="cohort-nav" [attr.aria-label]="'courses.profNav.navegacionDeLaCohorte' | t">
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
                [attr.aria-label]="tab.label"
              >
                @if (tab.isGroupIcon) {
                  <span class="group-icon" aria-hidden="true">
                    <generic-icon name="user" [size]="15" label="" />
                    <generic-icon name="user" [size]="12" label="" />
                  </span>
                } @else {
                  <generic-icon [name]="tab.icon" [size]="16" />
                }
                <span class="nav-label">{{ tab.label }}</span>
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
      max-width: 80rem;
      margin: 0 auto;
      padding: 0 1.5rem;
    }

    .nav-container {
      display: flex;
      align-items: center;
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
      color: var(--tpi-secondary);
      border-bottom-color: var(--tpi-secondary);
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
    { id: 'general', label: 'General', path: 'general', icon: 'folder' },
    { id: 'chat', label: 'Chat', path: 'chat', icon: 'chat' },
    { id: 'roster', label: 'Padrón de Alumnos', path: 'roster', icon: 'user' },
    { id: 'invitations', label: 'Invitaciones', path: 'invitations', icon: 'bell' },
    {
      id: 'pending-requests',
      label: 'Solicitudes Pendientes',
      path: 'pending-requests',
      icon: 'clock',
    },
    { id: 'attendance', label: 'Asistencias', path: 'attendance', icon: 'check' },
    { id: 'grades', label: 'Calificaciones', path: 'grades', icon: 'star' },
    { id: 'groups', label: 'Grupos', path: 'groups', icon: 'user', isGroupIcon: true },
    { id: 'settings', label: 'Configuración', path: 'settings', icon: 'lock' },
  ];

  readonly navTabs = computed(() => {
    if (this.isStudent()) {
      return this.allNavTabs.filter(tab => tab.id === 'general');
    }
    return this.allNavTabs;
  });
}
