import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import { Capability, PermissionsService } from '../../../../core/services/permissions.service';

import { AdminNotificationCenterComponent } from './admin-notification-center.component';

interface BackofficeTab {
  id: string;
  label: string;
  route: string;
  /** Capability the section's route requires; the tab is hidden without it. */
  capability?: Capability;
  /** Prefix that keeps the tab active, when the section spans several routes. */
  match?: string;
}

/** Sections of the Backoffice, in the order of the mock's menu. */
const SECTIONS: BackofficeTab[] = [
  { id: 'home', label: 'Panel de control', route: '/admin' },
  {
    id: 'parameters',
    label: 'Parámetros globales',
    route: '/admin/parameters',
    capability: 'editGlobalConfig',
  },
  { id: 'admins', label: 'Administradores', route: '/admin/admins' },
  {
    id: 'providers',
    label: 'Proveedores LLM',
    route: '/admin/llm/providers',
    capability: 'editGlobalConfig',
  },
  { id: 'models', label: 'Modelos LLM', route: '/admin/llm/models' },
  {
    id: 'calibration',
    label: 'Calibración',
    route: '/admin/llm/golden-set/profile',
    match: '/admin/llm/golden-set',
    capability: 'editGlobalConfig',
  },
  { id: 'audit', label: 'Auditoría', route: '/admin/audit' },
  { id: 'ingestion', label: 'Monitor de datos', route: '/admin/ingestion' },
  {
    id: 'teacher-panel',
    label: 'Panel docente',
    route: '/admin/reports/teacher',
    capability: 'viewTeacherPanel',
  },
  {
    id: 'kpis',
    label: 'KPIs de encuestas',
    route: '/admin/reports/kpis',
    capability: 'editGlobalConfig',
  },
  {
    id: 'report-builder',
    label: 'Constructor de reportes',
    route: '/admin/reports/builder',
    capability: 'editGlobalConfig',
  },
  {
    id: 'alerts',
    label: 'Alertas y umbrales',
    route: '/admin/alerts',
    capability: 'editGlobalConfig',
  },
];

/**
 * Layout for the Backoffice (Tema 12) admin routes: a title and a navigation tab bar to move between its sections and
 * the ErrorApi notifications captured by `adminErrorInterceptor` above whichever screen is active.
 */
@Component({
  selector: 'app-backoffice-shell',
  standalone: true,
  imports: [RouterLink, RouterOutlet, AdminNotificationCenterComponent],
  template: `
    <header class="page-head">
      <h1>Backoffice</h1>
      <p>
        Configuración global de la plataforma: parámetros, proveedores de IA, auditoría y monitoreo
        de eventos.
      </p>
    </header>
    <nav class="tpi-tabs" aria-label="Secciones del backoffice">
      @for (tab of tabs(); track tab.id) {
        <a
          class="tpi-tab"
          [routerLink]="tab.route"
          [attr.aria-selected]="tab.id === activeId()"
          [attr.aria-current]="tab.id === activeId() ? 'page' : null"
        >
          {{ tab.label }}
        </a>
      }
    </nav>
    <app-admin-notification-center />
    <router-outlet />
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem 1.5rem 0;
    }
    .page-head {
      margin-bottom: 1rem;
    }
    .page-head p {
      margin: 0.375rem 0 0;
      max-width: 64ch;
      color: var(--tpi-text-secondary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackofficeShellComponent {
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);

  protected readonly tabs = computed(() =>
    SECTIONS.filter(section => !section.capability || this.permissions.can(section.capability)),
  );

  private readonly url = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** The section whose route is the longest prefix of the current URL ("/admin" only matches itself). */
  protected readonly activeId = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    const prefixOf = (section: BackofficeTab): string => section.match ?? section.route;
    const match = [...SECTIONS]
      .sort((a, b) => prefixOf(b).length - prefixOf(a).length)
      .find(section => path === prefixOf(section) || path.startsWith(`${prefixOf(section)}/`));
    return match?.id ?? '';
  });
}
