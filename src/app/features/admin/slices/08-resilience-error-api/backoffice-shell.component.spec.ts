import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { matchScreen } from '../../../../core/layout/navigation/backoffice-catalog';
import { Role } from '../../../../core/models/auth.model';
import { Capability, PermissionsService } from '../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import { AdminCourseCatalogService } from '../../data-access/admin-course-catalog.service';
import { BackofficeShellComponent } from './backoffice-shell.component';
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

/** Renders the shell at a URL, with the health requests answered. */
async function renderAt(
  url: string,
  providers: unknown[],
  health: { alerts?: unknown[]; sources?: unknown[] } = {},
): Promise<{ shell: ComponentFixture<BackofficeShellComponent>; host: HTMLElement }> {
  configure(providers);
  await TestBed.inject(Router).navigateByUrl(url);
  const shell = TestBed.createComponent(BackofficeShellComponent);
  shell.detectChanges();
  await answerHealth(shell, health.alerts, health.sources);
  return { shell, host: shell.nativeElement as HTMLElement };
}

const tabButtons = (host: HTMLElement): HTMLButtonElement[] =>
  Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]'));

/** Visible name of a tab, without its counter. */
function tabName(tab: HTMLElement): string {
  const copy = tab.cloneNode(true) as HTMLElement;
  copy.querySelector('.tpi-count')?.remove();
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Names of the breadcrumb, from the Backoffice to the current screen, without the separators. */
const trail = (shell: HTMLElement): string =>
  Array.from(shell.querySelectorAll('nav.tpi-campus-breadcrumb > :not(.tpi-sep)'))
    .map(crumb => crumb.textContent?.trim() ?? '')
    .join(' / ');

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

  describe('tabs', () => {
    it('offers the sections of the active group as tabs, with the current one selected', async () => {
      const { host } = await renderAt('/admin/users', [allowing('all')]);

      expect(host.querySelector('.group-label')).toBeNull();
      expect(tabButtons(host).map(tabName)).toEqual(['Usuarios', 'Solicitudes de acceso']);
      const selected = tabButtons(host).filter(tab => tab.getAttribute('aria-selected') === 'true');
      expect(selected.map(tabName)).toEqual(['Usuarios']);
    });

    it('shows no tabs on the overview, where no group is active', async () => {
      const { host } = await renderAt('/admin', [allowing('all')]);

      expect(host.querySelector('generic-tabs')).toBeNull();
      expect(host.querySelector('[role="tabpanel"]')).toBeNull();
    });

    it('keeps the group of a screen that hangs from one of its sections', async () => {
      const { host } = await renderAt('/admin/llm/golden-set/runs', [allowing('all')]);

      expect(trail(host)).toContain('IA');
      const selected = tabButtons(host).filter(tab => tab.getAttribute('aria-selected') === 'true');
      expect(selected.map(tabName)).toEqual(['Calibración']);
    });

    it('shows the AI usage screens as the tabs of their own group, with no nested row', async () => {
      const { host } = await renderAt('/admin/ai-consumption', [allowing('all')]);

      expect(tabButtons(host).map(tabName)).toEqual([
        'Resumen',
        'Saldo por proveedor',
        'Dominios',
        'Evolución del costo',
        'Usuarios y cursos',
      ]);
      expect(host.querySelectorAll('generic-tabs').length).toBe(1);
    });

    it('keeps the AI group tabs as they were, without AI usage', async () => {
      const { host } = await renderAt('/admin/llm/providers', [allowing('all')]);

      expect(tabButtons(host).map(tabName)).toEqual([
        'Proveedores LLM',
        'Modelos LLM',
        'Calibración',
      ]);
    });

    it('keeps Dominios selected on the detail of a domain', async () => {
      const { host } = await renderAt('/admin/ai-consumption/domains/rag', [allowing('all')]);

      const selected = tabButtons(host).filter(tab => tab.getAttribute('aria-selected') === 'true');
      expect(selected.map(tabName)).toEqual(['Dominios']);
    });

    it('selects the summary only on its own route, not on the screens below it', async () => {
      const { host } = await renderAt('/admin/ai-consumption/providers', [allowing('all')]);

      const selected = tabButtons(host).filter(tab => tab.getAttribute('aria-selected') === 'true');
      expect(selected.map(tabName)).toEqual(['Saldo por proveedor']);
    });

    it('shows a GESTOR only the account sections they manage, nothing ADMIN only', async () => {
      // GIVEN: the real permission rules, with a session whose only role is GESTOR
      const { host } = await renderAt('/admin/users', [
        {
          provide: TokenStoreService,
          useValue: {
            hasAnyRole: (allowed: Role[]): boolean => allowed.includes('GESTOR'),
            isAdmin: (): boolean => false,
            userId: signal<string | null>(null),
          },
        },
      ]);

      // THEN: no tab leads to a route the GESTOR cannot open
      expect(tabButtons(host).map(tabName)).toEqual(['Usuarios', 'Solicitudes de acceso']);
    });

    it('does not request health data for a user who cannot read it', () => {
      configure([allowing(['manageUsers'])]);
      const shell = TestBed.createComponent(BackofficeShellComponent);
      shell.detectChanges();

      TestBed.inject(HttpTestingController).expectNone(() => true);
    });

    it('shows the teacher panel on its own capability, without the governance sections', async () => {
      const { host } = await renderAt('/admin/reports/teacher', [allowing(['viewTeacherPanel'])]);

      // A lone section needs no tab to be chosen: the breadcrumb already says where the user is.
      expect(tabButtons(host)).toEqual([]);
      expect(trail(host)).toBe('Backoffice / Monitoreo / Panel docente');
      expect(host.textContent).not.toContain('Alertas');
    });

    it('draws no tab bar when only one section of the group is left to the user', async () => {
      // Parameters and system settings need editGlobalConfig, so the terms are left alone.
      const { host } = await renderAt('/admin/legal/terms', [allowing(['manageTerms'])]);

      expect(tabButtons(host)).toEqual([]);
      expect(host.querySelector('generic-tabs')).toBeNull();
      expect(host.querySelector('[role="tabpanel"]')).toBeNull();
      expect(trail(host)).toBe('Backoffice / Configuración / Términos y Condiciones');
    });

    it('keeps the tab bar for a group with several sections', async () => {
      const { host } = await renderAt('/admin/users', [allowing('all')]);

      expect(tabButtons(host).length).toBeGreaterThan(1);
      expect(host.querySelector('[role="tabpanel"]')).not.toBeNull();
    });

    it('links the routed screen to the selected tab', async () => {
      const { host } = await renderAt('/admin/alerts', [allowing('all')]);
      const selected = tabButtons(host).find(tab => tab.getAttribute('aria-selected') === 'true');
      const panel = host.querySelector('[role="tabpanel"]');

      expect(panel?.getAttribute('aria-labelledby')).toBe(selected?.id);
      expect(selected?.getAttribute('aria-controls')).toBe(panel?.id);
    });

    it('goes to a section when its tab is clicked', async () => {
      const { shell, host } = await renderAt('/admin/audit', [allowing('all')]);
      const router = TestBed.inject(Router);

      tabButtons(host)
        .find(tab => tabName(tab) === 'Constructor de reportes')
        ?.click();
      await shell.whenStable();

      expect(router.url).toBe('/admin/reports/builder');
    });

    it('keeps the current tab selected when a guard holds the navigation back', async () => {
      const { shell, host } = await renderAt('/admin/audit', [allowing('all')]);
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(false);

      tabButtons(host)
        .find(tab => tabName(tab) === 'Constructor de reportes')
        ?.click();
      await shell.whenStable();
      shell.detectChanges();

      const selected = tabButtons(host).filter(tab => tab.getAttribute('aria-selected') === 'true');
      expect(selected.map(tabName)).toEqual(['Auditoría']);
    });
  });

  describe('counters', () => {
    const counterOf = (host: HTMLElement, name: string): string | undefined =>
      tabButtons(host)
        .find(tab => tabName(tab) === name)
        ?.querySelector('.tpi-count')
        ?.textContent?.trim();

    it('shows how many alerts are open and how many sources are stale', async () => {
      const { host } = await renderAt('/admin/alerts', [allowing('all')], {
        alerts: [{ id: 'a' }, { id: 'b' }],
        sources: [
          { sourceTeam: 'T03', stale: true },
          { sourceTeam: 'T02', stale: false },
        ],
      });

      expect(counterOf(host, 'Alertas y umbrales')).toBe('2');
      expect(counterOf(host, 'Monitor de datos')).toBe('1');
    });

    it('shows no counter when nothing needs attention', async () => {
      const { host } = await renderAt('/admin/alerts', [allowing('all')], {
        sources: [{ sourceTeam: 'T02', stale: false }],
      });

      expect(host.querySelector('.tpi-count')).toBeNull();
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

    it('is not shown on the overview', async () => {
      const { shell } = await openAt('/admin');

      expect(shell.querySelector('nav.tpi-campus-breadcrumb')).toBeNull();
    });

    it('names the group and the active tab on a section', async () => {
      const { shell } = await openAt('/admin/users');

      expect(trail(shell)).toBe('Backoffice / Cuentas / Usuarios');
      expect(shell.querySelector('.tpi-current')?.getAttribute('aria-current')).toBe('page');
      expect(shell.querySelector('.group-label')).toBeNull();
    });

    it('adds the screen that hangs from the section, with the section as a way back', async () => {
      const { shell } = await openAt('/admin/parameters/PAR-01/history');

      expect(trail(shell)).toBe(
        'Backoffice / Configuración / Parámetros de cursos / Historial de PAR-01',
      );
      expect(shell.querySelector('.tpi-current')?.getAttribute('aria-current')).toBe('page');
    });

    it('keeps the user screens under the Users section', async () => {
      const { shell } = await openAt('/admin/users/new');

      expect(trail(shell)).toBe('Backoffice / Cuentas / Usuarios / Nuevo administrador');
    });

    describe('the course of the teacher panel', () => {
      const courseId = '0776184b-9e91-4a76-b1b3-759eb057f97a';

      /** Opens the teacher panel of a course, with the names the catalog knows. */
      async function openCourse(names: [string, string][]): Promise<HTMLElement> {
        configure([
          allowing('all'),
          {
            provide: AdminCourseCatalogService,
            useValue: {
              names: signal(new Map(names)),
              entries: signal([]),
              ensureLoaded: vi.fn(),
            },
          },
        ]);
        const router = TestBed.inject(Router);
        const shellFixture = TestBed.createComponent(BackofficeShellComponent);
        await router.navigateByUrl(`/admin/reports/teacher/${courseId}`);
        shellFixture.detectChanges();
        await answerHealth(shellFixture);
        TestBed.inject(HttpTestingController)
          .match(req => req.url.includes('course-cohorts'))
          .forEach(req => req.flush({}));
        await shellFixture.whenStable();
        shellFixture.detectChanges();
        return shellFixture.nativeElement as HTMLElement;
      }

      it('is named by its name in the breadcrumb, never by its identifier', async () => {
        const shell = await openCourse([[courseId, 'Programación IV']]);

        expect(trail(shell)).toBe('Backoffice / Monitoreo / Panel docente / Programación IV');
        expect(shell.textContent).not.toContain(courseId);
      });

      it('says it has no name, instead of showing its identifier, when none can be read', async () => {
        const shell = await openCourse([]);

        expect(trail(shell)).toBe('Backoffice / Monitoreo / Panel docente / Curso sin nombre');
        expect(shell.textContent).not.toContain(courseId);
        expect(shell.textContent).not.toContain(courseId.slice(0, 8));
      });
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

      expect(trail(shell)).toBe('Backoffice / IA / Calibración / Corridas de calibración');
    });

    it('names the AI usage group and the screen on its summary', async () => {
      const { shell } = await openAt('/admin/ai-consumption');

      expect(trail(shell)).toBe('Backoffice / Consumo de IA / Resumen');
    });

    it('names the domain of the AI usage detail under Dominios, with its translated name', async () => {
      const { shell } = await openAt('/admin/ai-consumption/domains/open_answer_grader');

      expect(trail(shell)).toBe(
        'Backoffice / Consumo de IA / Dominios / Corrector de desafíos teóricos',
      );
    });

    it('shows a domain code it cannot name as it came, instead of an empty crumb', async () => {
      const { shell } = await openAt('/admin/ai-consumption/domains/unknown_domain');

      expect(trail(shell)).toBe('Backoffice / Consumo de IA / Dominios / unknown_domain');
    });

    it('goes back to the section when its crumb is clicked', async () => {
      const { shell, router, settle } = await openAt('/admin/parameters/PAR-01/history');

      shell.querySelectorAll<HTMLButtonElement>('nav.tpi-campus-breadcrumb .crumb')[2]?.click();
      await settle();

      expect(router.url).toBe('/admin/parameters');
    });

    it('goes to the first section of the group when the group crumb is clicked', async () => {
      const { shell, router, settle } = await openAt('/admin/llm/golden-set/runs');

      shell.querySelectorAll<HTMLButtonElement>('nav.tpi-campus-breadcrumb .crumb')[1]?.click();
      await settle();

      expect(router.url).toBe('/admin/llm/providers');
    });

    it('goes back to the overview from the home shortcut', async () => {
      const { shell, router, settle } = await openAt('/admin/users/U-1/role');

      shell.querySelector<HTMLButtonElement>('nav.tpi-campus-breadcrumb .crumb')?.click();
      await settle();

      expect(router.url).toBe('/admin');
    });
  });
});
