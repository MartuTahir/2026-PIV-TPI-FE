import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import { GenericBreadcrumb, GenericBreadcrumbItem } from '@2026-p4-fe/ui';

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
  {
    id: 'admins',
    label: 'Administradores',
    route: '/admin/admins',
    capability: 'editGlobalConfig',
  },
  {
    id: 'providers',
    label: 'Proveedores LLM',
    route: '/admin/llm/providers',
    capability: 'editGlobalConfig',
  },
  {
    id: 'models',
    label: 'Modelos LLM',
    route: '/admin/llm/models',
    capability: 'editGlobalConfig',
  },
  {
    id: 'calibration',
    label: 'Calibración',
    route: '/admin/llm/golden-set/profile',
    match: '/admin/llm/golden-set',
    capability: 'editGlobalConfig',
  },
  { id: 'audit', label: 'Auditoría', route: '/admin/audit', capability: 'editGlobalConfig' },
  {
    id: 'ingestion',
    label: 'Monitor de datos',
    route: '/admin/ingestion',
    capability: 'editGlobalConfig',
  },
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
 * Screens that hang from a section: where they live (a segment starting with a colon takes any value),
 * the section they belong to and the name of the screen, given the value of that segment.
 */
const SUB_SCREENS: readonly {
  segments: readonly string[];
  sectionId: string;
  label: (param: string) => string;
}[] = [
  {
    segments: ['admin', 'parameters', ':key', 'history'],
    sectionId: 'parameters',
    label: key => `Historial de ${key}`,
  },
  {
    segments: ['admin', 'llm', 'golden-set', 'runs'],
    sectionId: 'calibration',
    label: () => 'Corridas de calibración',
  },
  {
    segments: ['admin', 'llm', 'golden-set', 'cases'],
    sectionId: 'calibration',
    label: () => 'Casos del golden set',
  },
  {
    segments: ['admin', 'reports', 'teacher', ':courseId'],
    sectionId: 'teacher-panel',
    label: courseId => `Curso ${courseId}`,
  },
];

/**
 * Decodes a URL segment; a badly encoded one (for example `%E0%A4%A`) is returned as it came,
 * because `decodeURIComponent` throws on it and the breadcrumb must not break the layout.
 *
 * @param segment URL segment as it arrived.
 * @returns the decoded segment, or the raw one when it cannot be decoded.
 */
function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * Matches a path against the location of a screen.
 *
 * @param path path of the current URL, without query or fragment.
 * @param segments location of the screen; a segment starting with a colon takes any value.
 * @returns the value of the colon segment ('' when there is none), or null when it does not match.
 */
export function matchScreen(path: string, segments: readonly string[]): string | null {
  const parts = path.split('/').filter(part => part !== '');
  if (parts.length !== segments.length) {
    return null;
  }
  let param = '';
  for (let index = 0; index < segments.length; index++) {
    if (segments[index].startsWith(':')) {
      param = safeDecode(parts[index]);
    } else if (segments[index] !== parts[index]) {
      return null;
    }
  }
  return param;
}

/** Where the breadcrumb takes the user back to: the control panel of the Backoffice. */
const HOME_ROUTE = '/admin';

/**
 * Layout for the Backoffice (Tema 12) admin routes: a title and a navigation tab bar to move between its sections and
 * the ErrorApi notifications captured by `adminErrorInterceptor` above whichever screen is active.
 */
@Component({
  selector: 'app-backoffice-shell',
  standalone: true,
  imports: [GenericBreadcrumb, RouterLink, RouterOutlet, AdminNotificationCenterComponent],
  template: `
    @if (breadcrumb().length > 0) {
      <generic-breadcrumb
        [items]="breadcrumb()"
        [showHome]="true"
        homeLabel="Backoffice"
        navLabel="Ubicación en el Backoffice"
        (homeClick)="goTo(homeRoute)"
        (itemClick)="goTo($event.id)"
      />
    }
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
    generic-breadcrumb {
      display: block;
      margin-bottom: 0.75rem;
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

  protected readonly homeRoute = HOME_ROUTE;

  /**
   * Trail back to the control panel: the section the user is in and, on a screen that hangs from it,
   * the name of that screen. Empty on the control panel itself, which has nowhere to go back to.
   * Each item carries the route it leads to as its id.
   */
  protected readonly breadcrumb = computed<GenericBreadcrumbItem[]>(() => {
    const path = this.url().split(/[?#]/)[0];
    const section = SECTIONS.find(candidate => candidate.id === this.activeId());
    if (!section || path === HOME_ROUTE) {
      return [];
    }
    for (const screen of SUB_SCREENS) {
      const param = matchScreen(path, screen.segments);
      if (param !== null && screen.sectionId === section.id) {
        return [
          { id: section.route, label: section.label },
          { id: path, label: screen.label(param) },
        ];
      }
    }
    return [{ id: section.route, label: section.label }];
  });

  /**
   * Goes to a route of the Backoffice from the breadcrumb.
   *
   * @param route route to navigate to.
   */
  protected goTo(route: string): void {
    void this.router.navigateByUrl(route);
  }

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
