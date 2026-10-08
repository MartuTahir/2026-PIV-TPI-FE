import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Capability, PermissionsService } from '../../../../core/services/permissions.service';

import { BackofficeShellComponent } from './backoffice-shell.component';
import { AdminErrorNotificationService } from './data-access/admin-error-notification.service';
import { createErrorApiFixture } from './data-access/error-api.fixtures';

describe('BackofficeShellComponent', () => {
  let fixture: ComponentFixture<BackofficeShellComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BackofficeShellComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(BackofficeShellComponent);
  });

  it('places the notification center above the routed Backoffice screen', () => {
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const center = host.querySelector('app-admin-notification-center');
    const outlet = host.querySelector('router-outlet');

    expect(center).not.toBeNull();
    expect(outlet).not.toBeNull();
    expect(center?.compareDocumentPosition(outlet as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('shows the message of an ErrorApi notification published by the interceptor', () => {
    const notificationService = TestBed.inject(AdminErrorNotificationService);
    notificationService.showError(createErrorApiFixture(409, 'El modelo no está aprobado'));

    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('El modelo no está aprobado');
  });

  it('lists the Backoffice sections as navigation links under the title', () => {
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const links = Array.from(host.querySelectorAll<HTMLAnchorElement>('nav.tpi-tabs a.tpi-tab'));
    const audit = links.find(link => link.textContent?.includes('Auditoría'));

    expect(host.querySelector('h1')?.textContent).toContain('Backoffice');
    expect(links.length).toBeGreaterThan(1);
    expect(audit?.getAttribute('href')).toBe('/admin/audit');
  });

  describe('module tabs', () => {
    const MODULE_ROUTES: Record<string, string> = {
      'Panel de control': '/admin',
      'Parámetros globales': '/admin/parameters',
      Administradores: '/admin/admins',
      'Proveedores LLM': '/admin/llm/providers',
      'Modelos LLM': '/admin/llm/models',
      Calibración: '/admin/llm/golden-set/profile',
      Auditoría: '/admin/audit',
      'Monitor de datos': '/admin/ingestion',
      'Panel docente': '/admin/reports/teacher',
      'KPIs de encuestas': '/admin/reports/kpis',
      'Constructor de reportes': '/admin/reports/builder',
      'Alertas y umbrales': '/admin/alerts',
    };

    function render(allowed: readonly Capability[]): Map<string, string | null> {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [BackofficeShellComponent],
        providers: [
          provideRouter([]),
          {
            provide: PermissionsService,
            useValue: { can: (c: Capability) => allowed.includes(c) },
          },
        ],
      });
      const shell = TestBed.createComponent(BackofficeShellComponent);
      shell.detectChanges();
      const links = Array.from(
        (shell.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>(
          'nav.tpi-tabs a.tpi-tab',
        ),
      );
      return new Map(
        links.map(link => [link.textContent?.trim() ?? '', link.getAttribute('href')]),
      );
    }

    it('offers a tab for every module of the Backoffice to an ADMIN', () => {
      const tabs = render(['editGlobalConfig', 'viewTeacherPanel']);

      expect(Object.fromEntries(tabs)).toEqual(MODULE_ROUTES);
    });

    it('hides the modules whose route needs a capability the user does not have', () => {
      const tabs = render([]);

      expect([...tabs.keys()]).toEqual([
        'Panel de control',
        'Administradores',
        'Modelos LLM',
        'Auditoría',
        'Monitor de datos',
      ]);
    });

    it('shows the teacher panel on its own capability, without the governance modules', () => {
      const tabs = render(['viewTeacherPanel']);

      expect(tabs.get('Panel docente')).toBe('/admin/reports/teacher');
      expect(tabs.has('Alertas y umbrales')).toBe(false);
    });
  });
});
