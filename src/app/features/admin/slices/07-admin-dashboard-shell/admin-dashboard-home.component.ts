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
} from '@2026-p4-fe/ui';

import { EXTERNAL_PARAMETERS } from '../01-parameters-catalog/data-access/global-parameter.model';
import { ParametersService } from '../01-parameters-catalog/data-access/parameters.service';
import { CsvColumn, ExportService } from './services/export.service';
import { ExportRequest, ExportToolsComponent } from './ui/export-tools/export-tools.component';

export interface AdminKpi {
  id: string;
  title: string;
  value: string | number;
  changeLabel?: string;
  tone: 'cyan' | 'gold' | 'green' | 'red';
  icon: GenericIconName;
}

export interface NavigationCard {
  title: string;
  description: string;
  route: string;
  icon: GenericIconName;
  tone: 'cyan' | 'magenta' | 'gold' | 'green';
  badgeText: string;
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
    ExportToolsComponent,
  ],
  templateUrl: './admin-dashboard-home.component.html',
  styleUrl: './admin-dashboard-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminDashboardHomeComponent {
  private readonly parametersService = inject(ParametersService);
  private readonly exportService = inject(ExportService);

  /** Parameters registry: feeds the KPIs and the catalog export. */
  readonly parametersResource = this.parametersService.parametersResource();

  readonly loading = computed(() => this.parametersResource.isLoading());

  /** Friendly error shown when the registry cannot be read (FE-5a / ErrorApi). */
  readonly errorMessage = computed(() =>
    this.parametersResource.error()
      ? 'No se pudieron cargar los datos de la consola de administración.'
      : null,
  );

  /** Parameters of the registry, flattened for the JSON and CSV export. */
  readonly exportableParameters = computed<ExportedParameter[]>(() =>
    (this.parametersResource.value() ?? []).map(param => ({
      key: param.key,
      name: param.name ?? '',
      value: param.value,
      version: param.version,
    })),
  );

  /** Governance KPIs, all derived from the parameters registry. */
  readonly kpis = computed<AdminKpi[]>(() => {
    const registry = this.parametersResource.value() ?? [];
    return [
      {
        id: 'kpi-params',
        title: 'Parámetros de la consola de administración',
        value: registry.length,
        changeLabel: 'Registro PAR-01..24',
        tone: 'cyan',
        icon: 'scroll',
      },
      {
        id: 'kpi-confirmed',
        title: 'Confirmados',
        value: registry.filter(param => param.status === 'CONFIRMED').length,
        changeLabel: 'Vigentes y versionados',
        tone: 'green',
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
        tone: 'cyan',
        icon: 'link',
      },
    ];
  });

  /** Shortcuts to the Backoffice modules; every route exists in admin.routes.ts. */
  readonly navCards = signal<NavigationCard[]>([
    {
      title: 'Parámetros Globales',
      description: 'Catálogo y ajuste de parámetros de economía y gobernanza (PAR-01..18).',
      route: '/admin/parameters',
      icon: 'scroll',
      tone: 'cyan',
      badgeText: 'HU01',
    },
    {
      title: 'Gestión de Administradores',
      description: 'Asignación de roles y salvaguardas de cuentas administrativas vía Tema 01.',
      route: '/admin/admins',
      icon: 'chat',
      tone: 'magenta',
      badgeText: 'HU03',
    },
    {
      title: 'Log de Auditoría',
      description:
        'Registro cronológico e inmutable de mutaciones con trazabilidad distribuida W3C.',
      route: '/admin/audit',
      icon: 'scroll',
      tone: 'gold',
      badgeText: 'Auditoría',
    },
    {
      title: 'Monitor de Ingesta',
      description: 'Consumo y deduplicación de eventos de cursos (T02) y desafíos (T03).',
      route: '/admin/ingestion',
      icon: 'check',
      tone: 'cyan',
      badgeText: 'HU08',
    },
  ]);

  /** Reloads the dashboard data. */
  retry(): void {
    this.parametersResource.reload();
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
