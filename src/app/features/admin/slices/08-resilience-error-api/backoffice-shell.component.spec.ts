import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Role } from '../../../../core/models/auth.model';
import { Capability, PermissionsService } from '../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import { BackofficeShellComponent, matchScreen } from './backoffice-shell.component';
import { AdminErrorNotificationService } from './data-access/admin-error-notification.service';
import { createErrorApiFixture } from './data-access/error-api.fixtures';

@Component({ selector: 'app-dummy-screen', template: '' })
class DummyScreenComponent {}

/** Everything the shell needs, with the permission rules left to each test. */
function configure(providers: unknown[] = []): void {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    imports: [BackofficeShellComponent],
    providers: [
      provideRouter([{ path: '**', component: DummyScreenComponent }]),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideSpanishI18n(),
      ...(providers as never[]),
    ],
  });
}

const allowing = (allowed: readonly Capability[] | 'all'): unknown => ({
  provide: PermissionsService,
  useValue: { can: (c: Capability): boolean => allowed === 'all' || allowed.includes(c) },
});

const NAV_LINKS = 'nav.side a.nav-link';

/** Answers the health requests the shell makes for an ADMIN, so the app can become stable. */
async function answerHealth(
  shell: ComponentFixture<BackofficeShellComponent>,
  alerts: unknown[] = [],
  sources: unknown[] = [],
): Promise<void> {
  const http = TestBed.inject(HttpTestingController);
  http.match(req => req.url.includes('alerts')).forEach(req => req.flush(alerts));
  http.match(req => req.url.includes('freshness')).forEach(req => req.flush(sources));
  await shell.whenStable();
  shell.detectChanges();
}

/** Name and target of every link of the navigation. */
function navLinks(host: HTMLElement): Map<string, string | null> {
  return new Map(
    Array.from(host.querySelectorAll<HTMLAnchorElement>(NAV_LINKS)).map(link => [
      link.querySelector(':scope > span')?.textContent?.trim() ??
        link.childNodes[0]?.textContent?.trim() ??
        '',
      link.getAttribute('href'),
    ]),
  );
}

describe('BackofficeShellComponent', () => {
  let fixture: ComponentFixture<BackofficeShellComponent>;

  beforeEach(() => {
    configure();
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

  describe('navigation', () => {
    function render(allowed: readonly Capability[] | 'all'): HTMLElement {
      configure([allowing(allowed)]);
      const shell = TestBed.createComponent(BackofficeShellComponent);
      shell.detectChanges();
      return shell.nativeElement as HTMLElement;
    }

    const ADMIN_LINKS: Record<string, string> = {
      Resumen: '/admin',
      Administradores: '/admin/admins',
      Usuarios: '/admin/users',
      Whitelist: '/admin/whitelist',
      Parámetros: '/admin/parameters',
      'Proveedores LLM': '/admin/llm/providers',
      'Modelos LLM': '/admin/llm/models',
      Calibración: '/admin/llm/golden-set/profile',
      'Alertas y umbrales': '/admin/alerts',
      'Monitor de datos': '/admin/ingestion',
      'Panel docente': '/admin/reports/teacher',
      'KPIs de encuestas': '/admin/reports/kpis',
      'Constructor de reportes': '/admin/reports/builder',
      Auditoría: '/admin/audit',
    };

    it('titles the page and offers every section of the Backoffice to an ADMIN, grouped by task', () => {
      const host = render('all');

      expect(host.querySelector('h1')?.textContent).toContain('Backoffice');
      expect(Object.fromEntries(navLinks(host))).toEqual(ADMIN_LINKS);
      expect(
        Array.from(host.querySelectorAll('nav.side .group-label')).map(h => h.textContent?.trim()),
      ).toEqual(['Cuentas', 'Configuración e IA', 'Monitoreo', 'Reportes y auditoría']);
    });

    it('shows only the overview when the user has no capability, and hides the empty groups', () => {
      const host = render([]);

      expect([...navLinks(host).keys()]).toEqual(['Resumen']);
      expect(host.querySelectorAll('nav.side .group').length).toBe(0);
    });

    it('shows a GESTOR the overview and the account screens they manage, nothing ADMIN only', () => {
      // GIVEN: the real permission rules, with a session whose only role is GESTOR
      configure([
        {
          provide: TokenStoreService,
          useValue: {
            hasAnyRole: (allowed: Role[]): boolean => allowed.includes('GESTOR'),
            isAdmin: (): boolean => false,
          },
        },
      ]);

      // WHEN
      const shell = TestBed.createComponent(BackofficeShellComponent);
      shell.detectChanges();

      // THEN: no link leads to a route the GESTOR cannot open
      expect([...navLinks(shell.nativeElement as HTMLElement).keys()]).toEqual([
        'Resumen',
        'Usuarios',
        'Whitelist',
      ]);
    });

    it('does not request health data for a user who cannot read it', () => {
      configure([allowing(['manageUsers'])]);
      const shell = TestBed.createComponent(BackofficeShellComponent);
      shell.detectChanges();

      TestBed.inject(HttpTestingController).expectNone(() => true);
    });

    it('shows the teacher panel on its own capability, without the governance sections', () => {
      const links = navLinks(render(['viewTeacherPanel']));

      expect(links.get('Panel docente')).toBe('/admin/reports/teacher');
      expect(links.has('Alertas y umbrales')).toBe(false);
    });

    it('marks the current section with aria-current and never with aria-selected', async () => {
      configure([allowing('all')]);
      const router = TestBed.inject(Router);
      await router.navigateByUrl('/admin/alerts');
      const shell = TestBed.createComponent(BackofficeShellComponent);
      shell.detectChanges();

      const host = shell.nativeElement as HTMLElement;
      const current = host.querySelectorAll(`${NAV_LINKS}[aria-current="page"]`);

      expect(current.length).toBe(1);
      expect(current[0].getAttribute('href')).toBe('/admin/alerts');
      expect(host.querySelector('[aria-selected]')).toBeNull();
    });

    it('opens the group of the current section on arrival', async () => {
      configure([allowing('all')]);
      await TestBed.inject(Router).navigateByUrl('/admin/audit');
      const shell = TestBed.createComponent(BackofficeShellComponent);
      shell.detectChanges();

      const open = Array.from(
        (shell.nativeElement as HTMLElement).querySelectorAll(
          'nav.side .group-toggle[aria-expanded="true"] .group-label',
        ),
      ).map(label => label.textContent?.trim());

      expect(open).toEqual(['Reportes y auditoría']);
    });

    it('hides the whole navigation and shows it again from the toggle', () => {
      const host = render('all');
      const toggle = host.querySelector<HTMLButtonElement>('.nav-toggle');

      toggle?.click();
      TestBed.tick();

      expect(host.querySelector<HTMLElement>('nav.side')?.hidden).toBe(true);
      expect(toggle?.getAttribute('aria-expanded')).toBe('false');

      toggle?.click();
      TestBed.tick();

      expect(host.querySelector<HTMLElement>('nav.side')?.hidden).toBe(false);
    });

    it('goes to a section from the "Go to" menu of narrow screens', async () => {
      configure([allowing('all')]);
      const router = TestBed.inject(Router);
      const shell = TestBed.createComponent(BackofficeShellComponent);
      shell.detectChanges();
      const host = shell.nativeElement as HTMLElement;

      await answerHealth(shell);

      host.querySelector<HTMLButtonElement>('generic-dropdown button')?.click();
      shell.detectChanges();
      const audit = Array.from(
        host.querySelectorAll<HTMLButtonElement>('generic-dropdown [role="menuitem"]'),
      ).find(item => item.textContent?.trim() === 'Auditoría');
      audit?.click();
      await shell.whenStable();

      expect(router.url).toBe('/admin/audit');
    });
  });

  describe('counters', () => {
    async function renderWithHealth(alerts: unknown[], sources: unknown[]): Promise<HTMLElement> {
      configure([allowing('all')]);
      const shell = TestBed.createComponent(BackofficeShellComponent);
      shell.detectChanges();
      await answerHealth(shell, alerts, sources);
      return shell.nativeElement as HTMLElement;
    }

    const badgeOf = (host: HTMLElement, name: string): string | undefined =>
      Array.from(host.querySelectorAll(NAV_LINKS))
        .find(link => link.textContent?.includes(name))
        ?.querySelector('generic-badge')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim();

    it('shows how many alerts are open and how many sources are stale, with text for screen readers', async () => {
      const host = await renderWithHealth(
        [{ id: 'a' }, { id: 'b' }],
        [
          { sourceTeam: 'T03', stale: true },
          { sourceTeam: 'T02', stale: false },
        ],
      );

      expect(badgeOf(host, 'Alertas y umbrales')).toBe('2 2 alertas activas');
      expect(badgeOf(host, 'Monitor de datos')).toBe('1 1 fuentes atrasadas');
    });

    it('shows no counter when nothing needs attention', async () => {
      const host = await renderWithHealth([], [{ sourceTeam: 'T02', stale: false }]);

      expect(host.querySelector('nav.side generic-badge')).toBeNull();
    });
  });

  describe('breadcrumb', () => {
    async function openAt(
      url: string,
    ): Promise<{ shell: HTMLElement; router: Router; settle: () => Promise<void> }> {
      configure([allowing('all')]);
      const router = TestBed.inject(Router);
      const shellFixture = TestBed.createComponent(BackofficeShellComponent);
      await router.navigateByUrl(url);
      shellFixture.detectChanges();
      await answerHealth(shellFixture);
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

    it('is not shown on the overview', async () => {
      const { shell } = await openAt('/admin');

      expect(shell.querySelector('nav.tpi-campus-breadcrumb')).toBeNull();
    });

    it('is not shown on a section, where the navigation already marks the location', async () => {
      const { shell } = await openAt('/admin/alerts');

      expect(shell.querySelector('nav.tpi-campus-breadcrumb')).toBeNull();
    });

    it('adds the screen that hangs from the section, with the section as a way back', async () => {
      const { shell } = await openAt('/admin/parameters/PAR-01/history');

      expect(trail(shell)).toBe('Backoffice / Parámetros / Historial de PAR-01');
      expect(shell.querySelector('.tpi-current')?.getAttribute('aria-current')).toBe('page');
    });

    it('keeps the user screens under the Users section', async () => {
      const { shell } = await openAt('/admin/users/new');

      expect(trail(shell)).toBe('Backoffice / Usuarios / Nuevo administrador');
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

    it('goes back to the overview from the home shortcut', async () => {
      const { shell, router, settle } = await openAt('/admin/users/U-1/role');

      shell.querySelector<HTMLButtonElement>('nav.tpi-campus-breadcrumb .crumb')?.click();
      await settle();

      expect(router.url).toBe('/admin');
    });
  });
});
