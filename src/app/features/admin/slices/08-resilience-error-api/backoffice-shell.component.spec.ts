import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Role } from '../../../../core/models/auth.model';
import { Capability, PermissionsService } from '../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import { BackofficeShellComponent, matchScreen } from './backoffice-shell.component';
import { AdminErrorNotificationService } from './data-access/admin-error-notification.service';
import { createErrorApiFixture } from './data-access/error-api.fixtures';

@Component({ selector: 'app-dummy-screen', template: '' })
class DummyScreenComponent {}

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
    // GIVEN: an ADMIN, who can open every section
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [BackofficeShellComponent],
      providers: [
        provideRouter([]),
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
      ],
    });
    fixture = TestBed.createComponent(BackofficeShellComponent);

    // WHEN
    fixture.detectChanges();

    // THEN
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
            useValue: { can: (c: Capability): boolean => allowed.includes(c) },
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

      expect([...tabs.keys()]).toEqual(['Panel de control']);
    });

    it('shows a GESTOR only the control panel, because the other modules are ADMIN only', () => {
      // GIVEN: the real permission rules, with a session whose only role is GESTOR
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [BackofficeShellComponent],
        providers: [
          provideRouter([]),
          {
            provide: TokenStoreService,
            useValue: {
              hasAnyRole: (allowed: Role[]): boolean => allowed.includes('GESTOR'),
              isAdmin: (): boolean => false,
            },
          },
        ],
      });

      // WHEN
      const shell = TestBed.createComponent(BackofficeShellComponent);
      shell.detectChanges();

      // THEN: no tab leads to a route the GESTOR cannot open
      const labels = Array.from(
        (shell.nativeElement as HTMLElement).querySelectorAll('nav.tpi-tabs a.tpi-tab'),
        link => link.textContent?.trim(),
      );
      expect(labels).toEqual(['Panel de control']);
    });

    it('shows the teacher panel on its own capability, without the governance modules', () => {
      const tabs = render(['viewTeacherPanel']);

      expect(tabs.get('Panel docente')).toBe('/admin/reports/teacher');
      expect(tabs.has('Alertas y umbrales')).toBe(false);
    });
  });

  describe('breadcrumb', () => {
    async function openAt(
      url: string,
    ): Promise<{ shell: HTMLElement; router: Router; settle: () => Promise<void> }> {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [BackofficeShellComponent],
        providers: [
          provideRouter([{ path: '**', component: DummyScreenComponent }]),
          { provide: PermissionsService, useValue: { can: (): boolean => true } },
        ],
      });
      const router = TestBed.inject(Router);
      const shellFixture = TestBed.createComponent(BackofficeShellComponent);
      await router.navigateByUrl(url);
      shellFixture.detectChanges();
      return {
        shell: shellFixture.nativeElement as HTMLElement,
        router,
        settle: async (): Promise<void> => {
          await shellFixture.whenStable();
          shellFixture.detectChanges();
        },
      };
    }

    /** Names of the breadcrumb, from the Backoffice to the current screen, without the separators. */
    const trail = (shell: HTMLElement): string =>
      Array.from(shell.querySelectorAll('nav.tpi-campus-breadcrumb > :not(.tpi-sep)'))
        .map(crumb => crumb.textContent?.trim() ?? '')
        .join(' / ');

    it('is not shown on the control panel', async () => {
      const { shell } = await openAt('/admin');

      expect(shell.querySelector('nav.tpi-campus-breadcrumb')).toBeNull();
    });

    it('names the section the user is in, one step below the Backoffice', async () => {
      const { shell } = await openAt('/admin/alerts');

      expect(trail(shell)).toBe('Backoffice / Alertas y umbrales');
    });

    it('adds the screen that hangs from the section, with the section as a way back', async () => {
      const { shell } = await openAt('/admin/parameters/PAR-01/history');

      expect(trail(shell)).toBe('Backoffice / Parámetros globales / Historial de PAR-01');
      expect(shell.querySelector('.tpi-current')?.getAttribute('aria-current')).toBe('page');
    });

    it('matchScreen_badlyEncodedSegment_returnsItRawInsteadOfThrowing', () => {
      // GIVEN: Angular's own router refuses such a URL, so the guard is tested on the function
      const segments = ['admin', 'parameters', ':key', 'history'];

      // WHEN / THEN
      expect(matchScreen('/admin/parameters/%E0%A4%A/history', segments)).toBe('%E0%A4%A');
      expect(matchScreen('/admin/parameters/PAR%2D01/history', segments)).toBe('PAR-01');
      expect(matchScreen('/admin/alerts', segments)).toBeNull();
    });

    it('keeps the calibration section as the parent of its runs', async () => {
      const { shell } = await openAt('/admin/llm/golden-set/runs');

      expect(trail(shell)).toBe('Backoffice / Calibración / Corridas de calibración');
    });

    it('goes back to the section when its crumb is clicked', async () => {
      const { shell, router, settle } = await openAt('/admin/parameters/PAR-01/history');

      shell.querySelectorAll<HTMLButtonElement>('nav.tpi-campus-breadcrumb .crumb')[1]?.click();
      await settle();

      expect(router.url).toBe('/admin/parameters');
    });

    it('goes back to the control panel from the home shortcut', async () => {
      const { shell, router, settle } = await openAt('/admin/alerts');

      shell.querySelector<HTMLButtonElement>('nav.tpi-campus-breadcrumb .crumb')?.click();
      await settle();

      expect(router.url).toBe('/admin');
    });
  });
});
