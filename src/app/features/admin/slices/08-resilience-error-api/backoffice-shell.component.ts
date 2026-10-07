import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import { GenericTabItem, GenericTabs } from '@2026-p4-fe/ui';

import { PermissionsService } from '../../../../core/services/permissions.service';

import { AdminNotificationCenterComponent } from './admin-notification-center.component';

interface BackofficeTab extends GenericTabItem {
  route: string;
  /** Only shown to roles that can edit the global configuration (ADMIN). */
  adminOnly: boolean;
}

/** Sections of the Backoffice, in the order of the mock's menu. */
const SECTIONS: BackofficeTab[] = [
  { id: 'home', label: 'Panel de control', route: '/admin', adminOnly: false },
  { id: 'parameters', label: 'Parámetros globales', route: '/admin/parameters', adminOnly: true },
  { id: 'admins', label: 'Administradores', route: '/admin/admins', adminOnly: false },
  { id: 'providers', label: 'Proveedores LLM', route: '/admin/llm/providers', adminOnly: true },
  { id: 'models', label: 'Modelos LLM', route: '/admin/llm/models', adminOnly: false },
  { id: 'audit', label: 'Auditoría', route: '/admin/audit', adminOnly: false },
  { id: 'ingestion', label: 'Monitor de datos', route: '/admin/ingestion', adminOnly: false },
  { id: 'contracts', label: 'Contratos', route: '/admin/contracts', adminOnly: false },
];

/**
 * Layout for the Backoffice (Tema 12) admin routes: a tab bar to move between its sections and
 * the ErrorApi notifications captured by `adminErrorInterceptor` above whichever screen is active.
 */
@Component({
  selector: 'app-backoffice-shell',
  standalone: true,
  imports: [GenericTabs, RouterOutlet, AdminNotificationCenterComponent],
  template: `
    <generic-tabs [tabs]="tabs()" [activeId]="activeId()" (tabChange)="open($event)" />
    <app-admin-notification-center />
    <router-outlet />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackofficeShellComponent {
  private readonly router = inject(Router);
  private readonly canEditConfig = inject(PermissionsService).can('editGlobalConfig');

  protected readonly tabs = computed(() =>
    SECTIONS.filter(section => this.canEditConfig || !section.adminOnly),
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
    const match = [...SECTIONS]
      .sort((a, b) => b.route.length - a.route.length)
      .find(section => path === section.route || path.startsWith(`${section.route}/`));
    return match?.id ?? '';
  });

  protected open(tab: GenericTabItem): void {
    const section = SECTIONS.find(candidate => candidate.id === tab.id);
    if (section) {
      void this.router.navigateByUrl(section.route);
    }
  }
}
