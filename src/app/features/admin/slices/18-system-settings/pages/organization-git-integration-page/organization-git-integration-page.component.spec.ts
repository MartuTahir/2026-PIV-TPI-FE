import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, ParamMap, Router, convertToParamMap } from '@angular/router';
import { signal } from '@angular/core';

import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { OrganizationContextService } from '../../../../../../core/organization/organization-context.service';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../../../core/services/token-store.service';
import {
  OrganizationGitIntegration,
  OrganizationGitIntegrationService,
} from '../../data-access/organization-git-integration.service';
import { OrganizationGitIntegrationPageComponent } from './organization-git-integration-page.component';

describe('OrganizationGitIntegrationPageComponent', () => {
  let fixture: ComponentFixture<OrganizationGitIntegrationPageComponent>;
  let element: HTMLElement;
  let stored: ReturnType<typeof signal<OrganizationGitIntegration | undefined>>;
  let error: ReturnType<typeof signal<unknown>>;
  let loading: ReturnType<typeof signal<boolean>>;
  let reload: ReturnType<typeof vi.fn>;
  let startInstallation: ReturnType<typeof vi.fn>;
  let navigate: ReturnType<typeof vi.fn>;
  let slug: ReturnType<typeof signal<string | null>>;
  let sessionOrganizationId: ReturnType<typeof signal<string | null>>;
  let queryParams: Subject<ParamMap>;

  const ORG_A = '00000000-0000-4000-8000-000000000001';
  const ORG_B = '00000000-0000-4000-8000-000000000002';

  const canonical: OrganizationGitIntegration = {
    provider: 'GITHUB',
    organization: 'org-login',
    organizationId: ORG_A,
    apiBaseUrl: 'https://api.github.com',
    installationId: 123,
    enabled: true,
    status: 'ACTIVE',
    updatedAt: '2026-10-24T12:00:00Z',
  };

  beforeEach(() => {
    stored = signal<OrganizationGitIntegration | undefined>(canonical);
    error = signal<unknown>(null);
    loading = signal(false);
    reload = vi.fn();
    startInstallation = vi.fn().mockReturnValue(
      of({
        authorizationUrl: 'https://github.com/apps/example/installations/new',
        expiresAt: '',
      }),
    );
    navigate = vi.fn().mockResolvedValue(true);
    slug = signal<string | null>('org-a');
    sessionOrganizationId = signal<string | null>(ORG_A);
    queryParams = new Subject<ParamMap>();

    TestBed.configureTestingModule({
      imports: [OrganizationGitIntegrationPageComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: OrganizationGitIntegrationService,
          useValue: {
            integrationResource: (): unknown => ({
              hasValue: (): boolean => !error() && !!stored(),
              value: stored,
              error,
              isLoading: loading,
              reload,
            }),
            startInstallation,
          },
        },
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
        {
          provide: TokenStoreService,
          useValue: { organizationId: (): string | null => sessionOrganizationId() },
        },
        {
          provide: OrganizationContextService,
          useValue: { slug: (): string | null => slug() },
        },
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParams.asObservable() } },
        { provide: Router, useValue: { navigate } },
      ],
    });
    fixture = TestBed.createComponent(OrganizationGitIntegrationPageComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  const panel = (): HTMLElement =>
    element.querySelector<HTMLElement>('app-organization-git-integration-panel')!;
  const button = (): HTMLButtonElement =>
    panel().querySelector<HTMLButtonElement>('.organization-git-action button')!;

  function redirectSpy(): MockInstance {
    return vi
      .spyOn(fixture.componentInstance, 'redirectToGithub')
      .mockImplementation(() => undefined);
  }

  it('shows the installation of the trusted session organization', () => {
    expect(panel().querySelector<HTMLInputElement>('input')?.value).toBe('org-login');
    expect(panel().textContent).toContain('Vinculada');
    expect(button().textContent).toContain('Volver a vincular');
  });

  it('treats 404 as not configured and leaves linking available', () => {
    stored.set(undefined);
    error.set(new HttpErrorResponse({ status: 404 }));
    fixture.detectChanges();

    expect(panel().textContent).not.toContain('No pudimos leer');
    expect(button().textContent).toContain('Vincular GitHub');
    expect(button().disabled).toBe(false);
  });

  it('shows a failed read with retry and blocks linking', () => {
    stored.set(undefined);
    error.set(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();

    expect(panel().textContent).toContain('No pudimos leer la conexión con GitHub.');
    expect(button().disabled).toBe(true);
    panel().querySelector<HTMLButtonElement>('generic-callout button')!.click();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('starts the installation with the focal return path of this organization', () => {
    const redirect = redirectSpy();

    button().click();

    expect(startInstallation).toHaveBeenCalledWith('/o/org-a/admin/git-integration');
    expect(redirect).toHaveBeenCalledWith('https://github.com/apps/example/installations/new');
  });

  it('prevents duplicate installation clicks while the POST is in flight', () => {
    const pending = new Subject<{ authorizationUrl: string; expiresAt: string }>();
    startInstallation.mockReturnValue(pending);
    redirectSpy();

    button().click();
    fixture.detectChanges();
    button().click();

    expect(startInstallation).toHaveBeenCalledTimes(1);
  });

  it('ignores an installation started in the previous organization', () => {
    const pending = new Subject<{ authorizationUrl: string; expiresAt: string }>();
    startInstallation.mockReturnValue(pending);
    const redirect = redirectSpy();

    button().click();
    fixture.detectChanges();
    sessionOrganizationId.set(ORG_B);
    fixture.detectChanges();
    pending.next({
      authorizationUrl: 'https://github.com/apps/example/installations/new',
      expiresAt: '',
    });
    fixture.detectChanges();

    expect(redirect).not.toHaveBeenCalled();
    expect(button().textContent).toContain('Vincular GitHub');
  });

  it('maps a forbidden start to the permission message', () => {
    startInstallation.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));

    button().click();
    fixture.detectChanges();

    expect(panel().textContent).toContain('No tenés permiso para vincular GitHub');
  });

  it('does not expose backend details when the start fails', () => {
    startInstallation.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 503, error: { detail: 'secret detail' } })),
    );

    button().click();
    fixture.detectChanges();

    expect(panel().textContent).toContain('No pudimos iniciar la vinculación');
    expect(panel().textContent).not.toContain('secret detail');
  });

  it.each([
    'javascript:alert(1)',
    'http://github.com/apps/example/installations/new',
    'https://example.com/install',
    'https://github.com.example.com/install',
    'https://user:password@github.com/install',
  ])('rejects unsafe authorization URL %s without navigating', authorizationUrl => {
    startInstallation.mockReturnValue(of({ authorizationUrl, expiresAt: '' }));
    const redirect = redirectSpy();

    button().click();
    fixture.detectChanges();

    expect(redirect).not.toHaveBeenCalled();
    expect(panel().textContent).toContain('No pudimos iniciar la vinculación');
  });

  it.each([
    ['installation_completed', 'GitHub confirmó la vinculación'],
    ['installation_cancelled', 'Cancelaste la instalación'],
    ['invalid_or_expired_state', 'venció o ya se usó'],
    ['installation_failed', 'No pudimos completar la vinculación'],
    ['<script>unknown</script>', 'No pudimos completar la vinculación'],
  ])('handles the callback result %s without trusting it as canonical state', (result, text) => {
    queryParams.next(convertToParamMap({ result, unrelated: 'keep' }));
    fixture.detectChanges();

    expect(panel().textContent).toContain(text);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { result: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );
  });

  it('clears the feedback of the previous organization when the session changes', () => {
    queryParams.next(convertToParamMap({ result: 'installation_completed' }));
    fixture.detectChanges();
    expect(panel().textContent).toContain('GitHub confirmó');

    slug.set('org-b');
    fixture.detectChanges();

    expect(panel().textContent).not.toContain('GitHub confirmó');
  });

  it('never shows the installation of the previous organization while another loads', () => {
    sessionOrganizationId.set(ORG_B);
    fixture.detectChanges();

    expect(panel().querySelector('input')).toBeNull();
    expect(panel().textContent).not.toContain('org-login');
    expect(button().textContent).toContain('Vincular GitHub');
  });

  it('never starts an installation without an organization context', () => {
    slug.set(null);

    button().click();
    fixture.detectChanges();

    expect(startInstallation).not.toHaveBeenCalled();
    expect(panel().textContent).toContain('No pudimos iniciar la vinculación');
  });
});
