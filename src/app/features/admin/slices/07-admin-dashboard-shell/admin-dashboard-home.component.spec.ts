import { HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { expect, vi } from 'vitest';

import { Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import {
  EXTERNAL_PARAMETERS,
  GlobalParameter,
} from '../01-parameters-catalog/data-access/global-parameter.model';
import { ParametersService } from '../01-parameters-catalog/data-access/parameters.service';
import { Observable, Subject } from 'rxjs';

import { AdminDashboardHomeComponent } from './admin-dashboard-home.component';
import { ExportService } from './services/export.service';
import { ReportExportJob } from './services/report-export.models';
import { ReportExportService } from './services/report-export.service';
import { ExportToolsComponent } from './ui/export-tools/export-tools.component';
import { ReportExportPanelComponent } from './ui/report-export-panel/report-export-panel.component';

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
  let resourceRequests: number;
  let exportService: {
    exportToJson: ReturnType<typeof vi.fn>;
    exportToCsv: ReturnType<typeof vi.fn>;
  };
  let reportRequests: Subject<ReportExportJob>;
  let reportExportApi: {
    request: ReturnType<typeof vi.fn>;
    track: ReturnType<typeof vi.fn>;
    download: ReturnType<typeof vi.fn>;
  };

  async function createFixture(
    state: {
      value?: GlobalParameter[];
      isLoading?: boolean;
      error?: unknown;
    },
    roles: Role[] = ['ADMIN'],
  ): Promise<void> {
    resourceRequests = 0;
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
    reportRequests = new Subject<ReportExportJob>();
    reportExportApi = {
      request: vi.fn((): Observable<ReportExportJob> => reportRequests.asObservable()),
      track: vi.fn((): Observable<ReportExportJob> => new Subject<ReportExportJob>()),
      download: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [AdminDashboardHomeComponent],
      providers: [
        provideRouter([]),
        {
          provide: ParametersService,
          useValue: {
            parametersResource: (): HttpResourceRef<GlobalParameter[] | undefined> => {
              resourceRequests++;
              return resource as unknown as HttpResourceRef<GlobalParameter[] | undefined>;
            },
          },
        },
        { provide: ExportService, useValue: exportService },
        { provide: ReportExportService, useValue: reportExportApi },
        {
          provide: TokenStoreService,
          useValue: {
            roles: (): Role[] => roles,
            isAdmin: (): boolean => roles.includes('ADMIN'),
            hasAnyRole: (allowed: Role[]): boolean => roles.some(role => allowed.includes(role)),
          },
        },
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

  function reportExportPanel(): ReportExportPanelComponent | undefined {
    return fixture.debugElement.query(By.directive(ReportExportPanelComponent))
      ?.componentInstance as ReportExportPanelComponent | undefined;
  }

  it('should send the report export asked in the panel and list the accepted job (09-T2)', async () => {
    await createFixture({ value: parameters });

    reportExportPanel()?.exportRequested.emit({
      exportType: 'COHORT_SUMMARY',
      courseId: 'CURS-2W2',
    });
    reportRequests.next({
      jobId: 'job-1',
      status: 'PENDING',
      exportType: 'COHORT_SUMMARY',
      format: 'CSV',
      courseId: 'CURS-2W2',
      downloadUrl: null,
      expiresAt: null,
      createdAt: null,
      completedAt: null,
      errorMessage: null,
    });
    fixture.detectChanges();

    expect(reportExportApi.request).toHaveBeenCalledWith({
      exportType: 'COHORT_SUMMARY',
      courseId: 'CURS-2W2',
    });
    expect(reportExportApi.track).toHaveBeenCalledWith('job-1');
    expect(
      reportExportPanel()
        ?.jobs()
        .map(job => job.jobId),
    ).toEqual(['job-1']);
    expect(element().textContent).toContain('Pendiente');
  });

  it('should not offer the report exports to a non-ADMIN role (05-N2)', async () => {
    await createFixture({ value: parameters }, ['GESTOR']);

    expect(reportExportPanel()).toBeUndefined();
  });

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
      '/admin/reports/teacher',
      '/admin/reports/kpis',
      '/admin/reports/builder',
      '/admin/alerts',
      '/admin/llm/providers',
      '/admin/llm/models',
      '/admin/llm/golden-set/profile',
      '/admin/users',
      '/admin/whitelist',
    ]);
  });

  function renderedModuleTitles(): string[] {
    return Array.from(element().querySelectorAll('.module-title')).map(
      title => title.textContent?.trim() ?? '',
    );
  }

  it('should offer every module and the governance block to an ADMIN (05-N2)', async () => {
    await createFixture({ value: parameters });

    expect(renderedModuleTitles()).toEqual([
      'Parámetros Globales',
      'Gestión de Administradores',
      'Log de Auditoría',
      'Monitor de Ingesta',
      'Panel Docente',
      'KPIs de Encuestas',
      'Constructor de Reportes',
      'Alertas y Umbrales',
      'Proveedores LLM',
      'Modelos LLM',
      'Calibración Institucional',
      'Usuarios',
      'Whitelist',
    ]);
    expect(element().querySelector('.bento-kpi-grid')).not.toBeNull();
    expect(element().querySelector('.role-notice')).toBeNull();
  });

  it('should hide the ADMIN-only modules and governance block from a GESTOR (05-N2)', async () => {
    await createFixture({ value: parameters }, ['GESTOR']);

    expect(renderedModuleTitles()).toEqual(['Usuarios', 'Whitelist']);
    expect(element().querySelector('.bento-kpi-grid')).toBeNull();
    expect(element().querySelector('app-export-tools')).toBeNull();
    expect(element().querySelector('.role-notice')?.textContent).toContain('exclusivos de ADMIN');
  });

  it('should not request the ADMIN-only registry for a GESTOR, so no 403 is shown (05-N2)', async () => {
    await createFixture({ error: new Error('403') }, ['GESTOR']);

    expect(resourceRequests).toBe(0);
    expect(fixture.componentInstance.loading()).toBe(false);
    expect(element().textContent).not.toContain(
      'No se pudieron cargar los datos de la consola de administración.',
    );
  });

  it('should say so when the role has no Backoffice module (05-N2)', async () => {
    await createFixture({ value: parameters }, ['PROFESSOR']);

    expect(renderedModuleTitles()).toEqual([]);
    expect(element().querySelector('.modules-empty')?.textContent).toContain(
      'Tu rol no tiene módulos del Backoffice disponibles.',
    );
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
