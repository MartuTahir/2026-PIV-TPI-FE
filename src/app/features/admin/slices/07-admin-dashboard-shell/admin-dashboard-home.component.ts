import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericIconName,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { Capability, PermissionsService } from '../../../../core/services/permissions.service';

import { ReportExportTracker } from './services/report-export-tracker.service';
import { ReportExportPanelComponent } from './ui/report-export-panel/report-export-panel.component';

export interface NavigationCard {
  title: string;
  description: string;
  route: string;
  icon: GenericIconName;
  tone: 'primary' | 'secondary' | 'gold' | 'success';
  badgeText: string;
  /** Capability the card's route requires; the card is hidden without it. */
  capability: Capability;
}

/**
 * Backoffice home (/admin), Slice 07: shortcuts to the modules the role may
 * open and the asynchronous report exports. It reads no data of its own: the
 * parameters registry, with its indicators and its export, lives in the
 * parameters catalog (/admin/parameters).
 */
@Component({
  selector: 'app-admin-dashboard-home',
  standalone: true,
  imports: [
    RouterLink,
    GenericCard,
    GenericButton,
    GenericBadge,
    GenericCallout,
    GenericIcon,
    GenericTitle,
    ReportExportPanelComponent,
  ],
  // One tracker per page: leaving the dashboard stops following its exports.
  providers: [ReportExportTracker],
  templateUrl: './admin-dashboard-home.component.html',
  styleUrl: './admin-dashboard-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminDashboardHomeComponent {
  private readonly permissions = inject(PermissionsService);

  /** Asynchronous report exports requested from this page (HU09, 09-T2). */
  readonly reportExports = inject(ReportExportTracker);

  /** Whether the ADMIN-only block (the report exports) applies to the role; follows the session. */
  readonly canManageConfig = computed(() => this.permissions.can('editGlobalConfig'));

  /**
   * Shortcuts to the Backoffice modules; every route exists in admin.routes.ts
   * and each card asks for the same capability its route guard checks.
   */
  readonly navCards = signal<NavigationCard[]>([
    {
      title: 'Parámetros Globales',
      description: 'Catálogo y ajuste de parámetros de economía y gobernanza.',
      route: '/admin/parameters',
      icon: 'scroll',
      tone: 'primary',
      badgeText: 'Configuración',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Gestión de Administradores',
      description: 'Asignación de roles y salvaguardas de cuentas administrativas vía Tema 01.',
      route: '/admin/admins',
      icon: 'chat',
      tone: 'secondary',
      badgeText: 'Roles',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Log de Auditoría',
      description:
        'Registro cronológico e inmutable de mutaciones con trazabilidad distribuida W3C.',
      route: '/admin/audit',
      icon: 'scroll',
      tone: 'gold',
      badgeText: 'Auditoría',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Monitor de datos',
      description: 'Consumo y deduplicación de eventos de cursos (T02) y desafíos (T03).',
      route: '/admin/ingestion',
      icon: 'check',
      tone: 'primary',
      badgeText: 'Datos',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Panel Docente',
      description: 'Alumnos de un curso ordenados por riesgo, con la frescura de sus datos.',
      route: '/admin/reports/teacher',
      icon: 'user',
      tone: 'success',
      badgeText: 'Docentes',
      capability: 'viewTeacherPanel',
    },
    {
      title: 'KPIs de Encuestas',
      description: 'Métricas CSAT de satisfacción consolidadas y agregadas por curso.',
      route: '/admin/reports/kpis',
      icon: 'star',
      tone: 'gold',
      badgeText: 'Encuestas',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Constructor de Reportes',
      description: 'Reportes dinámicos sobre el catálogo de métricas, con plantillas guardadas.',
      route: '/admin/reports/builder',
      icon: 'folder',
      tone: 'primary',
      badgeText: 'Reportes',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Alertas y Umbrales',
      description: 'Configuración de umbrales cuantitativos y monitoreo de alertas internas.',
      route: '/admin/alerts',
      icon: 'check',
      tone: 'gold',
      badgeText: 'Alertas',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Proveedores LLM',
      description: 'Credenciales, descubrimiento de modelos y prueba de conectividad.',
      route: '/admin/llm/providers',
      icon: 'link',
      tone: 'secondary',
      badgeText: 'Proveedores',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Modelos LLM',
      description: 'Registro de modelos y su ciclo de vida: activación y retiro.',
      route: '/admin/llm/models',
      icon: 'chat',
      tone: 'secondary',
      badgeText: 'Modelos',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Calibración Institucional',
      description: 'Perfil de golden set y rúbrica que T07 usa para calibrar los modelos.',
      route: '/admin/llm/golden-set/profile',
      icon: 'check',
      tone: 'secondary',
      badgeText: 'Calibración',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Usuarios',
      description: 'Altas, cambios de rol y bajas de cuentas de la plataforma.',
      route: '/admin/users',
      icon: 'user',
      tone: 'success',
      badgeText: 'Cuentas',
      capability: 'manageUsers',
    },
    {
      title: 'Whitelist',
      description: 'Correos habilitados para registrarse y solicitudes pendientes.',
      route: '/admin/whitelist',
      icon: 'lock',
      tone: 'secondary',
      badgeText: 'Accesos',
      capability: 'manageWhitelist',
    },
  ]);

  /** Shortcuts the current role may open; the rest are not offered (05-N2). */
  readonly visibleNavCards = computed(() =>
    this.navCards().filter(card => this.permissions.can(card.capability)),
  );
}
