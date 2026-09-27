import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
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
import { ExportToolsComponent } from './components/export-tools/export-tools.component';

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

/**
 * Portada principal del Backoffice (/admin) — Slice 7 (Shell Consolidado).
 * Presenta un Bento Grid de KPIs, accesos directos, herramientas de exportación y feedback de operación.
 */
@Component({
  selector: 'app-admin-dashboard-home',
  standalone: true,
  imports: [
    CommonModule,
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
  styleUrl: './admin-dashboard-home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminDashboardHomeComponent {
  /**
   * Estado de carga de la consola.
   */
  readonly loading = signal<boolean>(false);

  /**
   * Mensaje de error amigable recibido (FE-5a / ErrorApi).
   */
  readonly errorMessage = signal<string | null>(null);

  /**
   * KPIs generales de gobernanza de la plataforma.
   */
  readonly kpis = signal<AdminKpi[]>([
    {
      id: 'kpi-params',
      title: 'Parámetros Vigentes',
      value: 14,
      changeLabel: 'Catálogo PAR-01..18',
      tone: 'cyan',
      icon: 'scroll',
    },
    {
      id: 'kpi-admins',
      title: 'Administradores Activos',
      value: 2,
      changeLabel: 'Autenticación T01',
      tone: 'green',
      icon: 'check',
    },
    {
      id: 'kpi-outbox',
      title: 'Tasa Sincronización Outbox',
      value: '100%',
      changeLabel: 'Kafka administration.events',
      tone: 'green',
      icon: 'fire',
    },
    {
      id: 'kpi-integrations',
      title: 'Integraciones Cross-Team',
      value: 8,
      changeLabel: 'Contratos Activos',
      tone: 'gold',
      icon: 'chat',
    },
  ]);

  /**
   * Tarjetas de navegación rápida a los módulos del Backoffice.
   */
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
      route: '/admin/users',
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
      title: 'Monitor de Eventos & Outbox',
      description: 'Monitoreo de propagación de eventos y resiliencia del bus Kafka.',
      route: '/admin/events',
      icon: 'fire',
      tone: 'green',
      badgeText: 'HU02',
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

  /**
   * Reintenta la carga de datos limpiando errores.
   */
  retry(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    setTimeout(() => {
      this.loading.set(false);
    }, 600);
  }

  /**
   * Simula o configura un mensaje de error para verificar el feedback visual (FE-5a).
   */
  setError(message: string | null): void {
    this.errorMessage.set(message);
  }
}
