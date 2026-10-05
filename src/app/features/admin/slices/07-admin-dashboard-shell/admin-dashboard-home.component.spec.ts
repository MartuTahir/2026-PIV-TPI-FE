import { HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { expect, vi } from 'vitest';

import {
  EXTERNAL_PARAMETERS,
  GlobalParameter,
} from '../01-parameters-catalog/data-access/global-parameter.model';
import { ParametersService } from '../01-parameters-catalog/data-access/parameters.service';
import { AdminDashboardHomeComponent } from './admin-dashboard-home.component';
import { ExportService } from './services/export.service';
import { ExportToolsComponent } from './ui/export-tools/export-tools.component';

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
}

const parameters: GlobalParameter[] = [
  { key: 'PAR-01', name: 'Intentos diarios', value: 10, version: 1, status: 'CONFIRMED' },
  { key: 'PAR-13', value: 3, version: 2, status: 'CONFIRMED' },
  { key: 'PAR-19', value: 5, version: 1, status: 'CANDIDATE' },
];

describe('AdminDashboardHomeComponent', () => {
  let fixture: ComponentFixture<AdminDashboardHomeComponent>;
  let resource: FakeResource<GlobalParameter[]>;
  let exportService: {
    exportToJson: ReturnType<typeof vi.fn>;
    exportToCsv: ReturnType<typeof vi.fn>;
  };

  async function createFixture(state: {
    value?: GlobalParameter[];
    isLoading?: boolean;
    error?: unknown;
  }): Promise<void> {
    resource = {
      value: (): GlobalParameter[] | undefined => state.value,
      isLoading: (): boolean => state.isLoading ?? false,
      error: (): unknown => state.error,
      reload: (): boolean => {
        resource.reloadCalls++;
        return true;
      },
      reloadCalls: 0,
    };
    exportService = { exportToJson: vi.fn(), exportToCsv: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [AdminDashboardHomeComponent],
      providers: [
        provideRouter([]),
        {
          provide: ParametersService,
          useValue: {
            parametersResource: (): HttpResourceRef<GlobalParameter[] | undefined> =>
              resource as unknown as HttpResourceRef<GlobalParameter[] | undefined>,
          },
        },
        { provide: ExportService, useValue: exportService },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminDashboardHomeComponent);
    fixture.detectChanges();
  }

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function exportTools(): ExportToolsComponent {
    return fixture.debugElement.query(By.directive(ExportToolsComponent))
      .componentInstance as ExportToolsComponent;
  }

  it('should derive every KPI from the parameters registry', async () => {
    await createFixture({ value: parameters });

    const values = Object.fromEntries(
      fixture.componentInstance.kpis().map(kpi => [kpi.id, kpi.value]),
    );
    expect(values).toEqual({
      'kpi-params': 3,
      'kpi-confirmed': 2,
      'kpi-candidates': 1,
      'kpi-external': EXTERNAL_PARAMETERS.length,
    });
  });

  it('should tell the export tools how many parameters can be exported', async () => {
    await createFixture({ value: parameters });

    expect(exportTools().parametersCount()).toBe(3);
    expect(exportTools().auditLogsCount()).toBe(0);
  });

  it('should download the real parameters as JSON', async () => {
    await createFixture({ value: parameters });

    exportTools().exportRequested.emit({ dataset: 'parameters', format: 'json' });

    expect(exportService.exportToJson).toHaveBeenCalledWith(
      [
        { key: 'PAR-01', name: 'Intentos diarios', value: 10, version: 1 },
        { key: 'PAR-13', name: '', value: 3, version: 2 },
        { key: 'PAR-19', name: '', value: 5, version: 1 },
      ],
      expect.stringMatching(/^parametros-globales-\d{4}-\d{2}-\d{2}$/),
    );
  });

  it('should download the real parameters as CSV with readable headers', async () => {
    await createFixture({ value: parameters });

    exportTools().exportRequested.emit({ dataset: 'parameters', format: 'csv' });

    expect(exportService.exportToCsv).toHaveBeenCalledWith(
      expect.any(Array),
      expect.stringMatching(/^parametros-globales-/),
      [
        { key: 'key', header: 'Clave' },
        { key: 'name', header: 'Nombre' },
        { key: 'value', header: 'Valor' },
        { key: 'version', header: 'Versión' },
      ],
    );
  });

  it('should never download the audit log while it has no data source', async () => {
    await createFixture({ value: parameters });

    fixture.componentInstance.onExport({ dataset: 'audit', format: 'json' });

    expect(exportService.exportToJson).not.toHaveBeenCalled();
    expect(exportService.exportToCsv).not.toHaveBeenCalled();
  });

  it('should only link to routes that exist in the Backoffice', async () => {
    await createFixture({ value: parameters });

    const routes = fixture.componentInstance.navCards().map(card => card.route);
    expect(routes).toEqual([
      '/admin/parameters',
      '/admin/admins',
      '/admin/audit',
      '/admin/ingestion',
    ]);
  });

  it('should show a spinner while the data loads', async () => {
    await createFixture({ isLoading: true });

    expect(element().querySelector('generic-spinner')).not.toBeNull();
    expect(element().querySelector('app-export-tools')).toBeNull();
  });

  it('should show the error and reload on retry (FE-5a)', async () => {
    await createFixture({ error: new Error('boom') });

    expect(element().textContent).toContain(
      'No se pudieron cargar los datos de la consola de administración.',
    );
    element().querySelector<HTMLElement>('.feedback-alert generic-button')?.click();

    expect(resource.reloadCalls).toBe(1);
  });
});
