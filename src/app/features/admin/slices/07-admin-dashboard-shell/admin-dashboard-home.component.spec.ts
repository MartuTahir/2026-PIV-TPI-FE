import { HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { Observable, Subject } from 'rxjs';
import { expect, vi } from 'vitest';

import { Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import { GlobalParameter } from '../01-parameters-catalog/data-access/global-parameter.model';
import { ParametersService } from '../01-parameters-catalog/data-access/parameters.service';
import { AdminDashboardHomeComponent } from './admin-dashboard-home.component';
import { ReportExportJob } from './services/report-export.models';
import { ReportExportService } from './services/report-export.service';
import { ReportExportPanelComponent } from './ui/report-export-panel/report-export-panel.component';

describe('AdminDashboardHomeComponent', () => {
  let fixture: ComponentFixture<AdminDashboardHomeComponent>;
  let registryRequests: number;
  let reportRequests: Subject<ReportExportJob>;
  let reportExportApi: {
    request: ReturnType<typeof vi.fn>;
    track: ReturnType<typeof vi.fn>;
    download: ReturnType<typeof vi.fn>;
  };

  async function createFixture(roles: Role[] = ['ADMIN']): Promise<void> {
    registryRequests = 0;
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
          // The home no longer reads the registry (FX-01): any request is a regression.
          provide: ParametersService,
          useValue: {
            parametersResource: (): HttpResourceRef<GlobalParameter[] | undefined> => {
              registryRequests++;
              return {
                value: (): undefined => undefined,
                isLoading: (): boolean => false,
                error: (): undefined => undefined,
                reload: (): boolean => true,
              } as unknown as HttpResourceRef<GlobalParameter[] | undefined>;
            },
          },
        },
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

  function reportExportPanel(): ReportExportPanelComponent | undefined {
    return fixture.debugElement.query(By.directive(ReportExportPanelComponent))
      ?.componentInstance as ReportExportPanelComponent | undefined;
  }

  it('should send the report export asked in the panel and list the accepted job (09-T2)', async () => {
    await createFixture();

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
    await createFixture(['GESTOR']);

    expect(reportExportPanel()).toBeUndefined();
  });

  it('should not read the parameters registry for any role (FX-01)', async () => {
    await createFixture(['ADMIN']);
    expect(registryRequests).toBe(0);

    TestBed.resetTestingModule();
    await createFixture(['GESTOR']);
    expect(registryRequests).toBe(0);
  });

  it('should show neither the parameters KPIs nor the parameters export tools (FX-01)', async () => {
    await createFixture();

    expect(element().querySelector('.bento-kpi-grid')).toBeNull();
    expect(element().querySelector('generic-stat')).toBeNull();
    expect(element().querySelector('app-export-tools')).toBeNull();
    expect(element().textContent).not.toContain('Gestionados por otros temas');
    expect(element().textContent).not.toContain('Herramientas de exportación');
  });

  it('should show the modules right away, without waiting for any data (FX-01)', async () => {
    await createFixture();

    expect(element().querySelector('generic-spinner')).toBeNull();
    expect(element().querySelector('generic-callout[tone="danger"]')).toBeNull();
    expect(element().querySelectorAll('.module-card').length).toBeGreaterThan(0);
  });

  it('should only link to routes that exist in the Backoffice', async () => {
    await createFixture();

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

  it('should offer every module and the report exports to an ADMIN (05-N2)', async () => {
    await createFixture();

    expect(renderedModuleTitles()).toEqual([
      'Parámetros Globales',
      'Gestión de Administradores',
      'Log de Auditoría',
      'Monitor de datos',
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
    expect(reportExportPanel()).toBeDefined();
    expect(element().querySelector('.role-notice')).toBeNull();
  });

  it('should hide the ADMIN-only modules and exports from a GESTOR (05-N2)', async () => {
    await createFixture(['GESTOR']);

    expect(renderedModuleTitles()).toEqual(['Usuarios', 'Whitelist']);
    expect(reportExportPanel()).toBeUndefined();
    expect(element().querySelector('.role-notice')?.textContent).toContain('exclusivos de ADMIN');
  });

  it('should say so when the role has no Backoffice module (05-N2)', async () => {
    await createFixture(['PROFESSOR']);

    expect(renderedModuleTitles()).toEqual([]);
    expect(element().querySelector('.modules-empty')?.textContent).toContain(
      'Tu rol no tiene módulos del Backoffice disponibles.',
    );
  });
});
