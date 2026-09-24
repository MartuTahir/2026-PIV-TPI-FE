import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GenericButton, GenericCard, GenericIcon } from '@2026-p4-fe/ui';
import { ExportService } from '../../services/export.service';

/**
 * Componente de UI para disparar exportaciones en 1 clic a JSON y CSV (Slice 7).
 */
@Component({
  selector: 'app-export-tools',
  standalone: true,
  imports: [CommonModule, GenericCard, GenericButton, GenericIcon],
  templateUrl: './export-tools.component.html',
  styleUrl: './export-tools.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExportToolsComponent {
  private readonly exportService = inject(ExportService);

  /**
   * Datos del catálogo de parámetros a exportar.
   */
  readonly parameters = input<Record<string, unknown>[]>([]);

  /**
   * Datos del log de auditoría a exportar.
   */
  readonly auditLogs = input<Record<string, unknown>[]>([]);

  /**
   * Indica si la pantalla principal está cargando datos.
   */
  readonly loading = input<boolean>(false);

  exportParametersJson(): void {
    const data = this.parameters();
    const payload = data.length > 0 ? data : this.getSampleParameters();
    this.exportService.exportToJson(payload, `parametros-globales-${this.getTimestamp()}`);
  }

  exportParametersCsv(): void {
    const data = this.parameters();
    const payload = data.length > 0 ? data : this.getSampleParameters();
    this.exportService.exportToCsv(payload, `parametros-globales-${this.getTimestamp()}`, [
      { key: 'key', header: 'Clave' },
      { key: 'name', header: 'Nombre' },
      { key: 'value', header: 'Valor' },
      { key: 'version', header: 'Versión' },
    ]);
  }

  exportAuditJson(): void {
    const data = this.auditLogs();
    const payload = data.length > 0 ? data : this.getSampleAuditLogs();
    this.exportService.exportToJson(payload, `auditoria-backoffice-${this.getTimestamp()}`);
  }

  exportAuditCsv(): void {
    const data = this.auditLogs();
    const payload = data.length > 0 ? data : this.getSampleAuditLogs();
    this.exportService.exportToCsv(payload, `auditoria-backoffice-${this.getTimestamp()}`, [
      { key: 'id', header: 'ID Evento' },
      { key: 'action', header: 'Acción' },
      { key: 'targetKey', header: 'Parámetro' },
      { key: 'actorId', header: 'Usuario' },
      { key: 'timestamp', header: 'Fecha' },
    ]);
  }

  private getTimestamp(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private getSampleParameters(): Record<string, unknown>[] {
    return [
      { key: 'PAR-01', name: 'XP base por dificultad', value: '100/250/500', version: 1 },
      { key: 'PAR-04', name: 'Variación por calidad/tiempo', value: '15%', version: 1 },
      { key: 'PAR-13', name: 'Máximo de reintentos', value: 3, version: 1 },
    ];
  }

  private getSampleAuditLogs(): Record<string, unknown>[] {
    return [
      {
        id: 'evt-001',
        action: 'UPDATE',
        targetKey: 'PAR-13',
        actorId: 'usr-admin-01',
        timestamp: new Date().toISOString(),
      },
    ];
  }
}
