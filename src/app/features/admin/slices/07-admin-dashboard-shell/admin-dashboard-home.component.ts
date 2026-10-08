import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericIconName,
  GenericSpinner,
  GenericStat,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { Capability, PermissionsService } from '../../../../core/services/permissions.service';

import { EXTERNAL_PARAMETERS } from '../01-parameters-catalog/data-access/global-parameter.model';
import { ParametersService } from '../01-parameters-catalog/data-access/parameters.service';
import { CsvColumn, ExportService } from './services/export.service';
import { ReportExportTracker } from './services/report-export-tracker.service';
import { ExportRequest, ExportToolsComponent } from './ui/export-tools/export-tools.component';
import { ReportExportPanelComponent } from './ui/report-export-panel/report-export-panel.component';

export interface AdminKpi {
  id: string;
  title: string;
  value: string | number;
  changeLabel?: string;
  tone: 'primary' | 'gold' | 'success' | 'danger';
  icon: GenericIconName;
}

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

/** Row of the parameters export. */
type ExportedParameter = Record<string, unknown> & {
  key: string;
  name: string;
  value: unknown;
  version: number;
};

/** Columns of the parameters CSV, with the headers the admin reads. */
const PARAMETER_CSV_COLUMNS: CsvColumn<ExportedParameter>[] = [
  { key: 'key', header: 'Clave' },
  { key: 'name', header: 'Nombre' },
  { key: 'value', header: 'Valor' },
  { key: 'version', header: 'Versión' },
];

/**
 * Backoffice home (/admin), Slice 07: KPIs computed from the parameters
 * registry, shortcuts to the modules, one-click export of the real catalog
 * and operation feedback. Every number on screen comes from the backend.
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
    GenericSpinner,
    GenericIcon,
    GenericStat,
    GenericTitle,
    ExportToolsComponent,
    ReportExportPanelComponent,
  ],
  // One tracker per page: leaving the dashboard stops following its exports.
  providers: [ReportExportTracker],
  templateUrl: './admin-dashboard-home.component.html',
  styleUrl: './admin-dashboard-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminDashboardHomeComponent {
  private readonly parametersService = inject(ParametersService);
  private readonly exportService = inject(ExportService);
  private readonly permissions = inject(PermissionsService);

  /** Asynchronous report exports requested from this page (HU09, 09-T2). */
  readonly reportExports = inject(ReportExportTracker);

  /**
   * Whether the governance block (KPIs, catalog export) applies. The registry
   * is ADMIN-only behind /admin: GET /parameters answers 403 to a GESTOR, so
   * for them it is neither requested nor shown.
   */
  readonly canManageConfig = this.permissions.can('editGlobalConfig');

  /** Parameters registry: feeds the KPIs and the catalog export; not created for a GESTOR. */
  readonly parametersResource = this.canManageConfig
    ? this.parametersService.parametersResource()
    : undefined;

  readonly loading = computed(() => this.parametersResource?.isLoading() ?? false);

  /** Friendly error shown when the registry cannot be read (FE-5a / ErrorApi). */
  readonly errorMessage = computed(() =>
    this.parametersResource?.error()
      ? 'No se pudieron cargar los datos de la consola de administración.'
      : null,
  );

  /** Parameters of the registry, flattened for the JSON and CSV export. */
  readonly exportableParameters = computed<ExportedParameter[]>(() =>
    (this.parametersResource?.value() ?? []).map(param => ({
      key: param.key,
      name: param.name ?? '',
      value: param.value,
      version: param.version,
    })),
  );

  /** Governance KPIs, all derived from the parameters registry. */
  readonly kpis = computed<AdminKpi[]>(() => {
    const registry = this.parametersResource?.value() ?? [];
    return [
      {
        id: 'kpi-params',
        title: 'Parámetros de la consola de administración',
        value: registry.length,
        changeLabel: 'Registro PAR-01..24',
        tone: 'primary',
        icon: 'scroll',
      },
      {
        id: 'kpi-confirmed',
        title: 'Confirmados',
        value: registry.filter(param => param.status === 'CONFIRMED').length,
        changeLabel: 'Vigentes y versionados',
        tone: 'success',
        icon: 'check',
      },
      {
        id: 'kpi-candidates',
        title: 'Candidatos',
        value: registry.filter(param => param.status === 'CANDIDATE').length,
        changeLabel: 'Pendientes de confirmación',
        tone: 'gold',
        icon: 'clock',
      },
      {
        id: 'kpi-external',
        title: 'Gestionados por otros temas',
        value: EXTERNAL_PARAMETERS.length,
        changeLabel: 'Solo referencia',
        tone: 'primary',
        icon: 'link',
      },
    ];
  });

  /**
   * Shortcuts to the Backoffice modules; every route exists in admin.routes.ts
   * and each card asks for the same capability its route guard checks.
   */
  readonly navCards = signal<NavigationCard[]>([
    {
      title: 'Parámetros Globales',
      description: 'Catálogo y ajuste de parámetros de economía y gobernanza (PAR-01..24).',
      route: '/admin/parameters',
      icon: 'scroll',
      tone: 'primary',
      badgeText: 'HU01',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Gestión de Administradores',
      description: 'Asignación de roles y salvaguardas de cuentas administrativas vía Tema 01.',
      route: '/admin/admins',
      icon: 'chat',
      tone: 'secondary',
      badgeText: 'HU03',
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
      title: 'Monitor de Ingesta',
      description: 'Consumo y deduplicación de eventos de cursos (T02) y desafíos (T03).',
      route: '/admin/ingestion',
      icon: 'check',
      tone: 'primary',
      badgeText: 'HU08',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Panel Docente',
      description: 'Alumnos de un curso ordenados por riesgo, con la frescura de sus datos.',
      route: '/admin/reports/teacher',
      icon: 'user',
      tone: 'success',
      badgeText: 'HU12',
      capability: 'viewTeacherPanel',
    },
    {
      title: 'KPIs de Encuestas',
      description: 'Métricas CSAT de satisfacción consolidadas y agregadas por curso.',
      route: '/admin/reports/kpis',
      icon: 'star',
      tone: 'gold',
      badgeText: 'HU13',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Constructor de Reportes',
      description: 'Reportes dinámicos sobre el catálogo de métricas, con plantillas guardadas.',
      route: '/admin/reports/builder',
      icon: 'folder',
      tone: 'primary',
      badgeText: 'HU15',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Alertas y Umbrales',
      description: 'Configuración de umbrales cuantitativos y monitoreo de alertas internas.',
      route: '/admin/alerts',
      icon: 'check',
      tone: 'gold',
      badgeText: 'HU14',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Proveedores LLM',
      description: 'Credenciales, descubrimiento de modelos y prueba de conectividad.',
      route: '/admin/llm/providers',
      icon: 'link',
      tone: 'secondary',
      badgeText: 'HU04',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Modelos LLM',
      description: 'Registro de modelos y su ciclo de vida: activación y retiro.',
      route: '/admin/llm/models',
      icon: 'chat',
      tone: 'secondary',
      badgeText: 'HU05',
      capability: 'editGlobalConfig',
    },
    {
      title: 'Calibración Institucional',
      description: 'Perfil de golden set y rúbrica que T07 usa para calibrar los modelos.',
      route: '/admin/llm/golden-set/profile',
      icon: 'check',
      tone: 'secondary',
      badgeText: 'HU06',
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

  /** Reloads the dashboard data. */
  retry(): void {
    this.parametersResource?.reload();
  }

  /**
   * Downloads the requested data set. Only the parameters catalog has a data
   * source today; the audit log export stays disabled until its view exists.
   */
  onExport(request: ExportRequest): void {
    const rows = this.exportableParameters();
    if (request.dataset !== 'parameters' || rows.length === 0) {
      return;
    }
    const filename = `parametros-globales-${new Date().toISOString().slice(0, 10)}`;
    if (request.format === 'json') {
      this.exportService.exportToJson(rows, filename);
    } else {
      this.exportService.exportToCsv(rows, filename, PARAMETER_CSV_COLUMNS);
    }
  }
}
