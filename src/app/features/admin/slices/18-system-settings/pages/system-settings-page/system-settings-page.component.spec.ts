import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Params, Router, provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { Observable, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  MAX_ORGANIZATION_LOGO_BYTES,
  SystemSettingKey,
  SystemSettingValueMap,
  SystemSettingsService,
  TypedSystemSetting,
} from '../../../../../../core/config/system-settings';
import {
  SystemSettingsStub,
  createSystemSettingsStub,
} from '../../../../../../core/config/system-settings/system-settings.testing';
import { I18nPort } from '../../../../../../core/i18n';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ApiError, ProblemDetails } from '../../../../../../core/models/problem-details.model';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  MicroserviceCapabilitiesResponse,
  ParameterCapability,
  ParameterDefinitionRequest,
} from '../../../01-parameters-catalog/data-access/parameter-definition-creation.models';
import { ParametersService } from '../../../01-parameters-catalog/data-access/parameters.service';
import { ParameterCreateDrawerComponent } from '../../../01-parameters-catalog/ui/parameter-create-drawer/parameter-create-drawer.component';

import {
  GlobalGitIntegration,
  GlobalGitIntegrationService,
} from '../../data-access/global-git-integration.service';
import {
  GitLinkSettings,
  GitLinkSettingsService,
} from '../../data-access/git-link-settings.service';
import {
  TrustedDevicesSetting,
  TrustedDevicesSettingsService,
} from '../../data-access/trusted-devices-settings.service';
import { SystemSettingsPageComponent, saveErrorKey } from './system-settings-page.component';

describe('SystemSettingsPageComponent', () => {
  let fixture: ComponentFixture<SystemSettingsPageComponent>;
  let settings: SystemSettingsStub;
  let toast: {
    success: ReturnType<typeof vi.fn>;
    warning: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };
  let parametersService: {
    createParameter: ReturnType<typeof vi.fn>;
    capabilitiesResource: ReturnType<typeof vi.fn>;
  };
  /** The capabilities lookup the page reads, driven by the specs of the creation drawer. */
  let capabilitiesStub: {
    value: ReturnType<typeof signal<MicroserviceCapabilitiesResponse | undefined>>;
    isLoading: ReturnType<typeof signal<boolean>>;
    status: ReturnType<typeof signal<string>>;
    error: ReturnType<typeof signal<unknown>>;
    reload: ReturnType<typeof vi.fn>;
  };
  let element: HTMLElement;

  /** The stored repository linking setting; `undefined` stands for a failed load. */
  let gitLinkStored: ReturnType<typeof signal<GitLinkSettings | undefined>>;
  let gitLinkReload: ReturnType<typeof vi.fn>;
  let gitLinkUpdate: ReturnType<typeof vi.fn>;

  /** The stored maximum of trusted devices (PAR-27); `undefined` stands for a failed load. */
  let trustedStored: ReturnType<typeof signal<TrustedDevicesSetting | undefined>>;
  let trustedReload: ReturnType<typeof vi.fn>;
  let trustedUpdate: ReturnType<typeof vi.fn>;

  const canonicalGit: GlobalGitIntegration = {
    provider: 'GITHUB',
    organization: 'canonical-global-org',
    apiBaseUrl: '',
    installationId: 123,
    enabled: true,
    status: 'ACTIVE',
    updatedAt: '',
  };
  let globalGitStored: ReturnType<typeof signal<GlobalGitIntegration | undefined>>;
  let globalGitError: ReturnType<typeof signal<unknown>>;
  let globalGitLoading: ReturnType<typeof signal<boolean>>;
  let globalGitStart: ReturnType<typeof vi.fn>;
  let globalGitReload: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    globalGitStored = signal<GlobalGitIntegration | undefined>(undefined);
    globalGitError = signal<unknown>(new HttpErrorResponse({ status: 404 }));
    globalGitLoading = signal(false);
    globalGitStart = vi.fn().mockReturnValue(
      of({
        authorizationUrl: 'https://github.com/apps/example/installations/new',
        expiresAt: '',
      }),
    );
    globalGitReload = vi.fn();
    trustedStored = signal<TrustedDevicesSetting | undefined>({ devices: 5 });
    trustedReload = vi.fn();
    trustedUpdate = vi.fn((devices: number) => of({ devices }));
    settings = createSystemSettingsStub();
    toast = { success: vi.fn(), warning: vi.fn(), error: vi.fn() };
    capabilitiesStub = {
      value: signal<MicroserviceCapabilitiesResponse | undefined>(undefined),
      isLoading: signal(false),
      status: signal('idle'),
      error: signal<unknown>(undefined),
      reload: vi.fn(),
    };
    parametersService = {
      createParameter: vi.fn().mockReturnValue(of({ param_key: 'test.param' })),
      capabilitiesResource: vi.fn().mockReturnValue(capabilitiesStub),
    };
    gitLinkStored = signal<GitLinkSettings | undefined>({
      gitLinkRequired: true,
      updatedAt: '2026-10-19T10:00:00Z',
      updatedBy: '0b6f5c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f',
      updatedByName: 'Ada Lovelace',
    });
    gitLinkReload = vi.fn();
    gitLinkUpdate = vi.fn((gitLinkRequired: boolean) =>
      of({
        gitLinkRequired,
        updatedAt: '2026-10-19T12:00:00Z',
        updatedBy: '5d9e8f7a-6b5c-4d3e-8f2a-9b8c7d6e5f4a',
        updatedByName: 'Grace Hopper',
      }),
    );
    TestBed.configureTestingModule({
      imports: [SystemSettingsPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: GlobalGitIntegrationService,
          useValue: {
            integrationResource: (): unknown => ({
              hasValue: (): boolean => !globalGitError() && !!globalGitStored(),
              value: globalGitStored,
              error: globalGitError,
              isLoading: globalGitLoading,
              reload: globalGitReload,
            }),
            startInstallation: globalGitStart,
          },
        },
        provideSpanishI18n(),
        { provide: SystemSettingsService, useValue: settings },
        { provide: ToastService, useValue: toast },
        { provide: ParametersService, useValue: parametersService },
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
        {
          provide: GitLinkSettingsService,
          useValue: {
            // Like a real httpResource: value() throws once the load failed.
            settingsResource: (): unknown => ({
              value: (): GitLinkSettings => {
                const stored = gitLinkStored();
                if (stored === undefined) throw new Error('Resource is in an error state');
                return stored;
              },
              hasValue: (): boolean => gitLinkStored() !== undefined,
              isLoading: (): boolean => false,
              set: (value: GitLinkSettings): void => gitLinkStored.set(value),
              reload: gitLinkReload,
            }),
            update: gitLinkUpdate,
          },
        },
        {
          provide: TrustedDevicesSettingsService,
          useValue: {
            // Like a real httpResource: value() throws once the load failed.
            settingResource: (): unknown => ({
              value: (): TrustedDevicesSetting => {
                const stored = trustedStored();
                if (stored === undefined) throw new Error('Resource is in an error state');
                return stored;
              },
              hasValue: (): boolean => trustedStored() !== undefined,
              isLoading: (): boolean => false,
              set: (value: TrustedDevicesSetting): void => trustedStored.set(value),
              reload: trustedReload,
            }),
            update: trustedUpdate,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(SystemSettingsPageComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  it('uses the neutral platform brand in empty logo and favicon previews', () => {
    expect(
      Array.from(element.querySelectorAll<HTMLElement>('.logo-placeholder')).map(placeholder =>
        placeholder.textContent?.trim(),
      ),
    ).toEqual(['Plataforma', 'Plataforma', 'Plataforma']);
  });

  it('keeps five groups beside the preview and puts formats and reports below, full width', () => {
    const ids = (selector: string): (string | null)[] =>
      Array.from(element.querySelectorAll(selector)).map(group =>
        group.getAttribute('aria-labelledby'),
      );
    expect(ids('.groups:not(.groups-wide) > fieldset')).toEqual([
      'h-settings-organization',
      'h-settings-global-git',
      'h-settings-git-link',
      'h-settings-trusted-devices',
      'h-settings-region',
    ]);
    expect(ids('.groups-wide > fieldset')).toEqual(['h-settings-formats', 'h-settings-reports']);
    expect(element.querySelector('.summary .preview-brand')?.textContent).toContain(
      'Plataforma educativa',
    );
    expect(
      Array.from(element.querySelectorAll('.group-description')).every(p => p.textContent?.trim()),
    ).toBe(true);
  });

  it('puts the actions after every field in the DOM, so the keyboard reaches Save last', () => {
    const follows = (anchor: Element, other: Element): boolean =>
      Boolean(anchor.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
    const summary = element.querySelector('.summary')!;
    const actions = element.querySelector('.summary .actions')!;

    expect(follows(element.querySelector('.groups:not(.groups-wide)')!, summary)).toBe(true);
    expect(follows(element.querySelector('.groups-wide')!, summary)).toBe(true);
    // The sticky preview needs its own stretched block: a grid area alone does not bound it.
    expect(summary.parentElement?.classList.contains('summary-column')).toBe(true);

    const fieldsAfterActions = Array.from(
      element.querySelectorAll<HTMLElement>('input, select, textarea, button'),
    ).filter(control => follows(actions, control) && !summary.contains(control));
    expect(fieldsAfterActions).toEqual([]);
  });

  function globalGitRegion(): HTMLElement {
    return element.querySelector<HTMLElement>('[aria-labelledby="h-settings-global-git"]')!;
  }

  it('previews the GitHub connection below institutional domains from canonical state', () => {
    const rows = (): HTMLElement[] => Array.from(element.querySelectorAll('.preview-row'));
    expect(rows()[1].querySelector('dt')?.textContent).toContain('Conexión con GitHub');
    expect(rows()[1].querySelector('dd')?.textContent).toContain('Sin vincular');
    globalGitStored.set({ ...canonicalGit, enabled: false });
    globalGitError.set(null);
    fixture.detectChanges();
    expect(rows()[1].querySelector('dd')?.textContent).toContain('Vinculado');
    globalGitError.set(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();
    expect(rows()[1].querySelector('dd')?.textContent?.trim()).toBe('—');
  });

  function globalGitButton(): HTMLButtonElement {
    return globalGitRegion().querySelector<HTMLButtonElement>('.global-git-action button')!;
  }

  it('places the global GitHub fieldset directly after Organization and allows a 404 empty state', () => {
    const groups = Array.from(element.querySelectorAll('.groups > fieldset'));
    expect(groups[0].getAttribute('aria-labelledby')).toBe('h-settings-organization');
    expect(groups[1]).toBe(globalGitRegion());
    expect(globalGitRegion().textContent).not.toContain('Todavía no vinculaste');
    const helpButton = globalGitRegion().querySelector('app-help-hint button');
    expect(helpButton?.getAttribute('aria-label')).toBe('Ayuda: Vincular GitHub');
    expect(helpButton?.closest('[role="heading"], legend, label')).toBeNull();
    expect(globalGitButton().disabled).toBe(false);
  });

  it('shows the canonical organization read-only and offers relinking, including a disabled integration', () => {
    globalGitStored.set({ ...canonicalGit, enabled: false });
    globalGitError.set(null);
    fixture.detectChanges();
    const input = globalGitRegion().querySelector<HTMLInputElement>('input')!;
    expect(input.value).toBe('canonical-global-org');
    expect(input.disabled).toBe(true);
    expect(globalGitRegion().textContent).toContain('Deshabilitada');
    expect(globalGitButton().textContent).toContain('Volver a vincular');
    expect(globalGitButton().disabled).toBe(false);
  });

  it('blocks installation while loading or on any failure other than 404 and offers retry', () => {
    globalGitLoading.set(true);
    fixture.detectChanges();
    expect(globalGitButton().disabled).toBe(true);
    globalGitLoading.set(false);
    globalGitError.set(new HttpErrorResponse({ status: 409 }));
    fixture.detectChanges();
    expect(globalGitButton().disabled).toBe(true);
    expect(globalGitRegion().textContent).toContain('No pudimos leer');
    globalGitRegion().querySelector<HTMLButtonElement>('generic-callout button')!.click();
    expect(globalGitReload).toHaveBeenCalled();
    expect(globalGitStart).not.toHaveBeenCalled();
  });

  it('starts the global installation in the same tab and prevents duplicate clicks', () => {
    const pending = new Subject<{ authorizationUrl: string; expiresAt: string }>();
    globalGitStart.mockReturnValue(pending);
    const redirect = vi
      .spyOn(fixture.componentInstance, 'redirectToGithub')
      .mockImplementation(() => undefined);
    globalGitButton().click();
    fixture.detectChanges();
    globalGitButton().click();
    expect(globalGitStart).toHaveBeenCalledTimes(1);
    expect(globalGitStart).toHaveBeenCalledWith();
    pending.next({
      authorizationUrl: 'https://github.com/apps/example/installations/new',
      expiresAt: '',
    });
    expect(redirect).toHaveBeenCalledWith('https://github.com/apps/example/installations/new');
  });

  it('preserves settings edited while installation starts and explains why navigation is blocked', () => {
    const pending = new Subject<{ authorizationUrl: string; expiresAt: string }>();
    globalGitStart.mockReturnValue(pending);
    const redirect = vi
      .spyOn(fixture.componentInstance, 'redirectToGithub')
      .mockImplementation(() => undefined);
    globalGitButton().click();
    const select = selects()[0];
    select.value = 'en';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    pending.next({
      authorizationUrl: 'https://github.com/apps/example/installations/new',
      expiresAt: '',
    });
    fixture.detectChanges();
    expect(redirect).not.toHaveBeenCalled();
    expect(globalGitButton().disabled).toBe(true);
    expect(globalGitRegion().textContent).toContain('Guardá o descartá');
    expect(select.value).toBe('en');
  });

  it('blocks installation for an unadded domain draft', () => {
    const input = element.querySelector<HTMLInputElement>('.add-domain-input input')!;
    input.value = 'example.edu';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(globalGitButton().disabled).toBe(true);
    expect(globalGitRegion().textContent).toContain('Guardá o descartá');
  });

  it('keeps backend errors private and allows retry after a failed POST', () => {
    globalGitStart.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 503, error: { detail: 'secret detail' } })),
    );
    globalGitButton().click();
    fixture.detectChanges();
    expect(globalGitRegion().textContent).toContain('No pudimos iniciar');
    expect(globalGitRegion().textContent).not.toContain('secret detail');
    expect(globalGitButton().disabled).toBe(false);
  });

  it.each([
    'javascript:alert(1)',
    'http://github.com/apps/example/installations/new',
    'https://example.com/install',
    'https://github.com.example.com/install',
    'https://user:password@github.com/install',
  ])('rejects unsafe authorization URL %s without navigating', authorizationUrl => {
    globalGitStart.mockReturnValue(of({ authorizationUrl, expiresAt: '' }));
    const redirect = vi
      .spyOn(fixture.componentInstance, 'redirectToGithub')
      .mockImplementation(() => undefined);
    globalGitButton().click();
    fixture.detectChanges();
    expect(redirect).not.toHaveBeenCalled();
    expect(globalGitRegion().textContent).toContain('No pudimos iniciar');
  });

  it.each([
    ['installation_completed', 'GitHub confirmó'],
    ['installation_cancelled', 'Cancelaste la instalación'],
    ['invalid_or_expired_state', 'venció o ya se usó'],
    ['installation_failed', 'No pudimos completar'],
    ['<script>unknown</script>', 'No pudimos completar'],
  ])(
    'handles the Backoffice callback %s without trusting it as canonical state',
    (result, message) => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      (TestBed.inject(ActivatedRoute).queryParams as Subject<Params>).next({
        result,
        unrelated: 'keep',
      });
      fixture.detectChanges();
      expect(globalGitRegion().textContent).toContain(message);
      expect(globalGitRegion().querySelector('input')).toBeNull();
      expect(globalGitReload).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(
        [],
        expect.objectContaining({
          queryParams: { result: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        }),
      );
    },
  );

  const selects = (): HTMLSelectElement[] => Array.from(element.querySelectorAll('select'));
  /** Text and number controls; the logo picker's hidden file input is not one of them. */
  const inputs = (): HTMLInputElement[] =>
    Array.from(element.querySelectorAll('input')).filter(
      input => input.type !== 'file' && input.getAttribute('role') !== 'switch',
    );
  const gitLinkSwitch = (): HTMLInputElement =>
    element.querySelector<HTMLInputElement>('input[role="switch"]')!;
  const toggleGitLink = (): void => {
    gitLinkSwitch().click();
    fixture.detectChanges();
  };
  // Number inputs in page order: the domain, the trusted devices maximum, then the three limits.
  const domainInput = (): HTMLInputElement => inputs()[0];
  const trustedDevicesInput = (): HTMLInputElement => inputs()[1];
  const limitInputs = (): HTMLInputElement[] => inputs().slice(2);
  const logoInput = (): HTMLInputElement =>
    element.querySelector<HTMLInputElement>('generic-import-button input[type="file"]')!;
  const pickLogo = async (file: File): Promise<void> => {
    const input = logoInput();
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await settle();
  };
  const domainBadges = (): HTMLElement[] =>
    Array.from(element.querySelectorAll('.domain-badge-item'));
  const button = (text: string): HTMLButtonElement =>
    Array.from(element.querySelectorAll('button')).find(b => b.textContent?.includes(text))!;
  const dialog = (): HTMLElement | null => element.querySelector('[role="alertdialog"]');
  /** The question asked before a change reaches every user (the kit's confirmation dialog). */
  const confirmation = (): HTMLElement | null =>
    element.querySelector('generic-confirm-modal.save-confirmation [role="alertdialog"]');

  const choose = (select: HTMLSelectElement, value: string): void => {
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const type = (input: HTMLInputElement, value: string): void => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const leave = (input: HTMLInputElement): void => {
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    fixture.detectChanges();
  };
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const submit = async (): Promise<void> => {
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };

  it('shows a placeholder while the settings load', () => {
    settings.isLoaded.set(false);
    settings.isLoading.set(true);
    fixture.detectChanges();

    expect(element.querySelector('form')).toBeNull();
    expect(element.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('offers to retry when the settings could not be loaded', () => {
    const reload = vi.spyOn(settings, 'reload');
    settings.isLoaded.set(false);
    settings.hasLoadError.set(true);
    fixture.detectChanges();

    expect(element.textContent).toContain('No se pudo cargar la configuración');
    button('Reintentar').click();
    expect(reload).toHaveBeenCalled();
  });

  it('shows the saved settings with readable choices and nothing to save', () => {
    expect(selects().map(select => select.value)).toEqual([
      'es',
      'America/Argentina/Cordoba',
      'dd/MM/yyyy HH:mm',
      '24h',
      'es-AR',
    ]);
    expect(domainBadges().map(b => b.textContent?.trim())).toContain('institucion.edu');
    expect(domainInput().placeholder).toBe('ej. frc.utn.edu.ar, gmail.com');
    expect(limitInputs().map(input => input.value)).toEqual(['7', '30', '180']);
    expect(selects()[1].selectedOptions[0].textContent).toContain(
      'GMT-03:00 · Córdoba (Argentina)',
    );
    expect(selects()[2].selectedOptions[0].textContent).toContain('25/10/2026 14:45');
    expect(selects()[4].selectedOptions[0].textContent).toContain(
      'Español (Argentina) · 1.234.567,89',
    );
    expect(element.textContent).toContain('No hay cambios sin guardar.');
    expect(button('Guardar cambios').disabled).toBe(true);
  });

  it('names what is pending as soon as a setting changes', () => {
    choose(selects()[2], 'yyyy-MM-dd HH:mm');
    type(limitInputs()[1], '45');

    expect(element.textContent).toContain(
      'Sin guardar: Formato de fecha y hora y Período de los reportes.',
    );
    expect(button('Guardar cambios').disabled).toBe(false);
  });

  describe('time cycle', () => {
    // Selects in page order: language, time zone, date format, number locale, then the cycle.
    const dateFormatSelect = (): HTMLSelectElement => selects()[2];
    const timeCycleSelect = (): HTMLSelectElement => selects()[3];

    it('starts on the 24-hour clock', () => {
      expect(timeCycleSelect().value).toBe('24h');
      expect(timeCycleSelect().disabled).toBe(false);
    });

    it('switches between 24h and 12h updating the pattern, and back to the original', () => {
      choose(timeCycleSelect(), '12h');
      expect(dateFormatSelect().value).toBe('dd/MM/yyyy hh:mm a');
      expect(element.textContent).toContain('Sin guardar: Formato de fecha y hora.');

      choose(timeCycleSelect(), '24h');
      expect(dateFormatSelect().value).toBe('dd/MM/yyyy HH:mm');
      expect(element.textContent).toContain('No hay cambios sin guardar.');
    });

    it('follows a 12-hour format picked in the format selector', () => {
      choose(dateFormatSelect(), 'yyyy-MM-dd hh:mm a');

      expect(timeCycleSelect().value).toBe('12h');
    });

    it('is off for a date-only format, which keeps its pattern', () => {
      choose(dateFormatSelect(), 'dd/MM/yyyy');

      expect(timeCycleSelect().disabled).toBe(true);
      expect(timeCycleSelect().value).toBe('none');
      expect(timeCycleSelect().selectedOptions[0].textContent).toContain('Sin hora');
      expect(dateFormatSelect().value).toBe('dd/MM/yyyy');
    });
  });

  it('saves only the changed settings, confirms it and keeps a saved note', async () => {
    const update = vi.spyOn(settings, 'update');
    choose(selects()[4], 'en-US');
    type(limitInputs()[1], '14');

    await submit();

    expect(update.mock.calls).toEqual([
      ['SYS-04', 'en-US'],
      ['SYS-05', { minDays: 7, defaultDays: 14, maxDays: 180 }],
    ]);
    expect(toast.success).toHaveBeenCalledWith(
      'Configuración guardada',
      'Los cambios ya se aplican en toda la plataforma.',
    );
    expect(element.textContent).toContain('Guardado a las');
    expect(button('Guardar cambios').disabled).toBe(true);
  });

  it('asks for confirmation before a language or time zone change reaches every user', async () => {
    const update = vi.spyOn(settings, 'update');
    choose(selects()[0], 'en');

    await submit();

    expect(update).not.toHaveBeenCalled();
    expect(confirmation()?.querySelector('h2')?.textContent?.trim()).toBe(
      '¿Aplicar el cambio a toda la plataforma?',
    );
    expect(confirmation()?.textContent).toContain('Antes: Español');
    expect(confirmation()?.textContent).toContain('Después: English');
    // A global change: the focus starts on the safe button, so Enter does not apply it.
    expect(document.activeElement).toBe(button('Seguir editando'));

    button('Aplicar a toda la plataforma').click();
    await settle();

    expect(update.mock.calls).toEqual([['SYS-01', 'en']]);
    expect(confirmation()).toBeNull();
    // The confirmation left with the focused button: focus lands on the status line, not <body>.
    expect(document.activeElement).toBe(element.querySelector('.actions-note'));
  });

  it('switches the platform language when the default language select changes', async () => {
    const i18n = TestBed.inject(I18nPort);

    choose(selects()[0], 'en');
    await settle();
    await vi.waitFor(() => expect(i18n.lang()).toBe('en'));

    choose(selects()[0], 'es');
    await settle();
    await vi.waitFor(() => expect(i18n.lang()).toBe('es'));
  });

  it('finishes rapid language changes in selection order without saving SYS-01', async () => {
    const i18n = TestBed.inject(I18nPort);
    const original = i18n.setLang.bind(i18n);
    let finishEnglish!: () => void;
    const pending = new Promise<void>(resolve => (finishEnglish = resolve));
    const change = vi.spyOn(i18n, 'setLang').mockImplementation(async language => {
      if (language === 'en') await pending;
      await original(language);
    });
    const update = vi.spyOn(settings, 'update');

    choose(selects()[0], 'en');
    await settle();
    choose(selects()[0], 'es');
    await settle();
    expect(change.mock.calls).toEqual([['en']]);

    finishEnglish();
    await settle();
    await vi.waitFor(() => expect(change.mock.calls).toEqual([['en'], ['es']]));
    await vi.waitFor(() => expect(i18n.lang()).toBe('es'));
    expect(i18n.lang()).toBe('es');
    expect(update).not.toHaveBeenCalled();
  });

  it('reports a dictionary failure and allows the next language change', async () => {
    const i18n = TestBed.inject(I18nPort);
    const change = vi.spyOn(i18n, 'setLang').mockRejectedValueOnce(new Error('dictionary offline'));
    const update = vi.spyOn(settings, 'update');

    choose(selects()[0], 'en');
    await settle();

    expect(i18n.lang()).toBe('es');
    expect(selects()[0].value).toBe('en');
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'No se pudo cambiar el idioma de esta sesión. Elegí el idioma de nuevo para reintentar.',
      ),
    );
    expect(update).not.toHaveBeenCalled();

    choose(selects()[0], 'es');
    await settle();
    await vi.waitFor(() => expect(change.mock.calls).toEqual([['en'], ['es']]));
    expect(i18n.lang()).toBe('es');
  });

  it('keeps editing when the confirmation is cancelled, with Esc as well', async () => {
    const update = vi.spyOn(settings, 'update');
    choose(selects()[1], 'UTC');
    await submit();

    button('Seguir editando').click();
    await settle();

    expect(update).not.toHaveBeenCalled();
    expect(confirmation()).toBeNull();
    expect(selects()[1].value).toBe('UTC');
    expect(document.activeElement).toBe(button('Guardar cambios'));

    await submit();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();

    expect(confirmation()).toBeNull();
  });

  it('never offers to apply the change again while a save is running', async () => {
    const pending = new Subject<TypedSystemSetting<SystemSettingKey>>();
    const update = vi.spyOn(settings, 'update').mockReturnValue(pending);
    choose(selects()[0], 'en');
    await submit();
    button('Aplicar a toda la plataforma').click();
    await settle();

    await submit();

    expect(confirmation()).toBeNull();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('drops the confirmation when the language or time zone change is undone', async () => {
    choose(selects()[0], 'en');
    await submit();

    choose(selects()[0], 'es');

    expect(confirmation()).toBeNull();
  });

  it('waits for the admin to leave a limit before pointing at its problem', () => {
    type(limitInputs()[1], '3');

    expect(limitInputs()[1].getAttribute('aria-invalid')).toBeNull();

    leave(limitInputs()[1]);

    expect(limitInputs()[1].getAttribute('aria-invalid')).toBe('true');
    expect(limitInputs()[0].getAttribute('aria-invalid')).toBeNull();
    expect(element.textContent).toContain(
      'El período por defecto no puede ser menor que el mínimo.',
    );

    type(limitInputs()[1], '30');

    expect(limitInputs()[1].getAttribute('aria-invalid')).toBeNull();
  });

  it('validates institutional domains, allows adding and removing multiple domains, and saves SYS-06', async () => {
    const update = vi.spyOn(settings, 'update');

    // Add a second domain with leading @ and comma separated
    type(domainInput(), '  @frc.utn.edu.ar, @gmail.com  ');
    button('Agregar').click();
    await settle();

    expect(domainBadges().map(b => b.textContent?.trim())).toEqual([
      'institucion.edu',
      'frc.utn.edu.ar',
      'gmail.com',
    ]);

    // Try adding duplicate domain
    type(domainInput(), 'GMAIL.COM');
    button('Agregar').click();
    await settle();
    expect(element.textContent).toContain('Ese dominio ya está en la lista.');

    // Remove the original domain
    const removeButtons = Array.from(
      element.querySelectorAll<HTMLButtonElement>('.domain-remove-btn'),
    );
    removeButtons[0].click();
    await settle();

    expect(domainBadges().map(b => b.textContent?.trim())).toEqual(['frc.utn.edu.ar', 'gmail.com']);

    await submit();
    expect(update.mock.calls).toEqual([['SYS-06', ['frc.utn.edu.ar', 'gmail.com']]]);
  });

  it('auto-commits pending valid domain typed in the input when submitting', async () => {
    const update = vi.spyOn(settings, 'update');
    type(domainInput(), '  @custom.edu.ar  ');

    await submit();
    expect(update.mock.calls).toEqual([['SYS-06', ['institucion.edu', 'custom.edu.ar']]]);
  });

  it('shows error when all institutional domains are removed', async () => {
    const removeButtons = Array.from(
      element.querySelectorAll<HTMLButtonElement>('.domain-remove-btn'),
    );
    removeButtons[0].click();
    await settle();

    await submit();
    expect(element.textContent).toContain(
      'Tenés que configurar al menos un dominio institucional.',
    );
    expect(button('Guardar cambios').disabled).toBe(false);
  });

  it('previews a picked logo and saves it under SYS-07', async () => {
    const update = vi.spyOn(settings, 'update');

    await pickLogo(new File(['png'], 'logo.png', { type: 'image/png' }));
    await vi.waitFor(() =>
      expect(element.querySelector('.logo-preview img')?.getAttribute('src')).toMatch(
        /^data:image\/png;base64,/,
      ),
    );
    expect(button('Guardar cambios').disabled).toBe(false);

    await submit();
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0][0]).toBe('SYS-07');
    expect(update.mock.calls[0][1]).toMatch(/^data:image\/png;base64,/);
  });

  it('accepts a logo the browser reports without a type, by its extension', async () => {
    await pickLogo(new File(['<svg/>'], 'logo.svg', { type: '' }));

    await vi.waitFor(() =>
      expect(element.querySelector('.logo-preview img')?.getAttribute('src')).toMatch(
        /^data:image\/svg\+xml;base64,/,
      ),
    );
    expect(element.textContent).not.toContain('El archivo debe ser SVG, PNG o WebP.');
  });

  it('rejects a logo that is not SVG, PNG or WebP, or that exceeds 512 KB', async () => {
    const update = vi.spyOn(settings, 'update');

    await pickLogo(new File(['gif'], 'logo.gif', { type: 'image/gif' }));
    expect(element.textContent).toContain('El archivo debe ser SVG, PNG o WebP.');

    const oversized = new File(['png'], 'logo.png', { type: 'image/png' });
    Object.defineProperty(oversized, 'size', { value: MAX_ORGANIZATION_LOGO_BYTES + 1 });
    await pickLogo(oversized);
    expect(element.textContent).toContain('El archivo supera el tamaño máximo de 512 KB.');
    expect(update).not.toHaveBeenCalled();
  });

  it('removes the configured logo and saves null', async () => {
    settings.settings.set({
      ...settings.settings(),
      organizationLogo: 'data:image/png;base64,iVBORw0KGgo=',
    });
    fixture.detectChanges();
    const update = vi.spyOn(settings, 'update');

    button('Quitar logotipo').click();
    await settle();
    expect(element.querySelector('.logo-preview img')).toBeNull();

    await submit();
    expect(update.mock.calls).toEqual([['SYS-07', null]]);
  });

  it('removes the configured favicon and saves null', async () => {
    settings.settings.set({
      ...settings.settings(),
      organizationFavicon: 'data:image/x-icon;base64,AAABAA==',
    });
    fixture.detectChanges();
    const update = vi.spyOn(settings, 'update');

    button('Quitar favicon').click();
    await settle();

    await submit();
    expect(update.mock.calls).toEqual([['SYS-08', null]]);
  });

  it('blocks the save and marks both fields of the broken rule', async () => {
    const update = vi.spyOn(settings, 'update');
    type(limitInputs()[1], '200');

    await submit();

    expect(update).not.toHaveBeenCalled();
    expect(element.textContent).toContain(
      'El período por defecto no puede ser mayor que el máximo.',
    );
    expect(limitInputs()[1].getAttribute('aria-invalid')).toBe('true');
    expect(limitInputs()[2].getAttribute('aria-invalid')).toBe('true');
  });

  it('keeps a rejected value next to its error while applying the others', async () => {
    const applied = settings.update.bind(settings);
    settings.update = <K extends SystemSettingKey>(
      key: K,
      value: SystemSettingValueMap[K],
    ): Observable<TypedSystemSetting<K>> =>
      key === 'SYS-02'
        ? throwError(() => new HttpErrorResponse({ status: 400 }))
        : applied(key, value);
    choose(selects()[0], 'en');
    choose(selects()[1], 'UTC');

    await submit();
    button('Aplicar a toda la plataforma').click();
    await settle();

    expect(settings.settings().language).toBe('en');
    expect(selects()[1].value).toBe('UTC');
    expect(selects()[1].getAttribute('aria-invalid')).toBe('true');
    expect(element.textContent).toContain('El servidor no aceptó este valor.');
    expect(toast.warning).toHaveBeenCalled();
  });

  it('moves focus to the message of a period the server rejected, and says nothing was saved', async () => {
    settings.update = (): Observable<never> =>
      throwError(() => new HttpErrorResponse({ status: 400 }));
    type(limitInputs()[2], '200');

    await submit();

    const callout = element.querySelector<HTMLElement>('generic-callout[tone="danger"]');
    expect(callout?.textContent).toContain('El servidor no aceptó este valor.');
    expect(document.activeElement).toBe(callout);
    expect(toast.error).toHaveBeenCalledWith(
      'No se guardaron los cambios',
      'La plataforma sigue con la configuración anterior. Revisá los campos marcados e intentá de nuevo.',
    );
  });

  it('discards the changes back to the saved settings', () => {
    choose(selects()[0], 'en');
    button('Descartar cambios').click();
    fixture.detectChanges();

    expect(selects()[0].value).toBe('es');
    expect(button('Guardar cambios').disabled).toBe(true);
  });

  it('holds a navigation back while there are unsaved changes', async () => {
    const page = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    expect(page.canLeave('/admin/parameters')).toBe(true);

    choose(selects()[2], 'yyyy-MM-dd HH:mm');

    expect(page.canLeave('/admin/parameters')).toBe(false);
    fixture.detectChanges();
    expect(dialog()?.textContent).toContain('¿Salir sin guardar la configuración?');

    button('Salir sin guardar').click();
    await settle();

    expect(navigate).toHaveBeenCalledWith('/admin/parameters');
  });

  it('keeps unsaved edits when the saved settings reload', () => {
    choose(selects()[2], 'yyyy-MM-dd HH:mm');

    settings.settings.update(saved => ({ ...saved, numberLocale: 'en-US' }));
    fixture.detectChanges();

    expect(selects()[2].value).toBe('yyyy-MM-dd HH:mm');
  });

  it('takes what another admin saved meanwhile for the fields this admin did not edit', async () => {
    const update = vi.spyOn(settings, 'update');
    choose(selects()[2], 'yyyy-MM-dd HH:mm');

    settings.settings.update(saved => ({ ...saved, numberLocale: 'en-US', language: 'en' }));
    fixture.detectChanges();

    expect(selects()[4].value).toBe('en-US');
    expect(selects()[0].value).toBe('en');
    expect(element.textContent).toContain('Sin guardar: Formato de fecha y hora.');

    await submit();

    expect(confirmation()).toBeNull();
    expect(update.mock.calls).toEqual([['SYS-03', 'yyyy-MM-dd HH:mm']]);
  });

  it('lets the admin leave while saving, and the save still finishes and reports', async () => {
    const page = fixture.componentInstance;
    const answer = new Subject<TypedSystemSetting<'SYS-03'>>();
    settings.update = <K extends SystemSettingKey>(): Observable<TypedSystemSetting<K>> =>
      answer as unknown as Observable<TypedSystemSetting<K>>;
    choose(selects()[2], 'yyyy-MM-dd HH:mm');
    await submit();

    expect(page.canLeave('/admin/parameters')).toBe(true);
    expect(dialog()).toBeNull();

    // A save cut by the page's destruction would never answer, and never toast.
    fixture.destroy();
    answer.next({ key: 'SYS-03', value: 'yyyy-MM-dd HH:mm', version: 2 });
    answer.complete();

    expect(toast.success).toHaveBeenCalledWith(
      'Configuración guardada',
      'Los cambios ya se aplican en toda la plataforma.',
    );
  });

  describe('repository linking', () => {
    const group = (): HTMLElement =>
      element.querySelector<HTMLElement>('[aria-labelledby="h-settings-git-link"]')!;
    const preview = (): string =>
      (element.querySelector('.summary .preview')?.textContent ?? '').replace(/\s+/g, ' ');

    it('shows the stored value, who changed it last and how it reads in the preview', () => {
      expect(group().textContent).toContain('Vinculación de repositorios');
      expect(gitLinkSwitch().checked).toBe(true);
      expect(group().textContent).toContain('Ada Lovelace');
      expect(group().textContent).not.toContain('0b6f5c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f');
      expect(preview()).toContain('Vinculación de repositorios Obligatoria');
    });

    it('never shows the author id when the name is missing', () => {
      gitLinkStored.set({
        gitLinkRequired: true,
        updatedAt: '2026-10-19T10:00:00Z',
        updatedBy: '0b6f5c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f',
        updatedByName: null,
      });
      fixture.detectChanges();

      expect(group().textContent).toContain('un administrador');
      expect(group().textContent).not.toContain('0b6f5c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f');
    });

    it('waits for the save button like every other setting', async () => {
      const update = vi.spyOn(settings, 'update');
      toggleGitLink();

      expect(gitLinkUpdate).not.toHaveBeenCalled();
      expect(element.textContent).toContain('Sin guardar: Vinculación de repositorios.');
      expect(preview()).toContain('Vinculación de repositorios Opcional');

      await submit();

      expect(gitLinkUpdate).toHaveBeenCalledWith(false);
      expect(update).not.toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalled();
      expect(gitLinkSwitch().checked).toBe(false);
      expect(group().textContent).toContain('Grace Hopper');
      expect(button('Guardar cambios').disabled).toBe(true);
    });

    it('saves it together with the other changed settings', async () => {
      const update = vi.spyOn(settings, 'update');
      toggleGitLink();
      choose(selects()[4], 'en-US');

      expect(element.textContent).toContain(
        'Sin guardar: Formato de números y Vinculación de repositorios.',
      );

      await submit();

      expect(update.mock.calls).toEqual([['SYS-04', 'en-US']]);
      expect(gitLinkUpdate).toHaveBeenCalledWith(false);
    });

    it('goes back to the stored value when the changes are discarded', () => {
      toggleGitLink();
      button('Descartar cambios').click();
      fixture.detectChanges();

      expect(gitLinkSwitch().checked).toBe(true);
      expect(button('Guardar cambios').disabled).toBe(true);
    });

    it('holds a navigation back while the switch is unsaved', () => {
      toggleGitLink();

      expect(fixture.componentInstance.canLeave('/admin/parameters')).toBe(false);
    });

    it('explains a concurrent change and shows the current value', async () => {
      gitLinkUpdate.mockReturnValue(
        throwError(() => new ApiError({ status: 409 } as ProblemDetails, 'conflict')),
      );
      toggleGitLink();

      await submit();

      expect(gitLinkReload).toHaveBeenCalled();
      expect(group().textContent).toContain(
        'Otra persona cambió esta opción al mismo tiempo. Mostramos el valor actual.',
      );
      expect(toast.error).toHaveBeenCalled();
    });

    it('keeps the rejected value next to its error when the save fails', async () => {
      gitLinkUpdate.mockReturnValue(throwError(() => new Error('boom')));
      toggleGitLink();

      await submit();

      expect(gitLinkSwitch().checked).toBe(false);
      expect(group().textContent).toContain('No se pudo guardar. Intentá de nuevo.');
    });

    it('offers to retry inside its group when it cannot be loaded, and the rest still works', () => {
      gitLinkStored.set(undefined);
      fixture.detectChanges();

      expect(element.querySelector('input[role="switch"]')).toBeNull();
      expect(group().textContent).toContain('No se pudo cargar esta opción.');
      expect(selects().length).toBe(5);
      expect(preview()).toContain('Vinculación de repositorios — ');

      button('Reintentar').click();
      expect(gitLinkReload).toHaveBeenCalled();
    });
  });

  it('names the page with the only h1 and each group with an h2, skipping no level', () => {
    // GIVEN
    const headings = Array.from(element.querySelectorAll('[role="heading"]'));

    // WHEN
    const levels = headings.map(heading => Number(heading.getAttribute('aria-level')));

    // THEN
    expect(headings[0].textContent?.trim()).toBe('Configuración del sistema');
    expect(levels[0]).toBe(1);
    expect(levels.slice(1).length).toBeGreaterThan(0);
    expect(levels.slice(1).every(level => level === 2)).toBe(true);
  });

  describe('trusted devices (PAR-27)', () => {
    const group = (): HTMLElement =>
      element.querySelector<HTMLElement>('fieldset[aria-labelledby="h-settings-trusted-devices"]')!;
    const summary = (): string =>
      (element.querySelector('.summary .preview')?.textContent ?? '').replace(/\s+/g, ' ');

    it('shows the stored maximum with its range, beside the other settings', () => {
      expect(element.querySelector('#h-settings-trusted-devices')?.textContent?.trim()).toBe(
        'Dispositivos de confianza',
      );
      expect(trustedDevicesInput().value).toBe('5');
      expect(trustedDevicesInput().min).toBe('0');
      expect(trustedDevicesInput().max).toBe('10');
      expect(group().textContent).toContain('Máximo de dispositivos por usuario');
      expect(group().textContent).toContain('entre 0 y 10');
      expect(group().textContent).toContain('Con 0 la función se desactiva.');
      expect(summary()).toContain('Dispositivos de confianza Hasta 5 por usuario');
      expect(button('Guardar cambios').disabled).toBe(true);
    });

    it('names it as pending as soon as the maximum changes', () => {
      type(trustedDevicesInput(), '3');

      expect(element.textContent).toContain('Sin guardar: Dispositivos de confianza.');
      expect(button('Guardar cambios').disabled).toBe(false);
    });

    it('is not a change to type the stored value again, even written differently', () => {
      type(trustedDevicesInput(), '05');

      expect(element.textContent).toContain('No hay cambios sin guardar.');
      expect(button('Guardar cambios').disabled).toBe(true);
    });

    it('saves the new maximum as a number and shows the stored one afterwards', async () => {
      type(trustedDevicesInput(), '3');

      await submit();

      expect(trustedUpdate.mock.calls).toEqual([[3]]);
      expect(trustedStored()).toEqual({ devices: 3 });
      expect(trustedDevicesInput().value).toBe('3');
      expect(toast.success).toHaveBeenCalled();
      expect(element.textContent).toContain('Guardado a las');
      expect(button('Guardar cambios').disabled).toBe(true);
    });

    it('saves 0, which turns the feature off, and says so in the preview', async () => {
      type(trustedDevicesInput(), '0');
      expect(summary()).toContain('Dispositivos de confianza Desactivados');

      await submit();

      expect(trustedUpdate.mock.calls).toEqual([[0]]);
    });

    it('saves it together with the system settings that changed, each with its own PUT', async () => {
      const update = vi.spyOn(settings, 'update');
      choose(selects()[4], 'en-US');
      type(trustedDevicesInput(), '2');

      await submit();

      expect(update.mock.calls).toEqual([['SYS-04', 'en-US']]);
      expect(trustedUpdate.mock.calls).toEqual([[2]]);
    });

    it('does not send the maximum when only another setting changed', async () => {
      choose(selects()[4], 'en-US');

      await submit();

      expect(trustedUpdate).not.toHaveBeenCalled();
    });

    it.each(['11', '-1', '100'])('waits for the admin to leave %s before pointing at it', value => {
      type(trustedDevicesInput(), value);
      expect(trustedDevicesInput().getAttribute('aria-invalid')).toBeNull();

      leave(trustedDevicesInput());

      expect(trustedDevicesInput().getAttribute('aria-invalid')).toBe('true');
      expect(group().textContent).toContain(
        'Ingresá un número entero de dispositivos entre 0 y 10.',
      );

      type(trustedDevicesInput(), '10');

      expect(trustedDevicesInput().getAttribute('aria-invalid')).toBeNull();
    });

    it('does not save a maximum out of range: it points at the field instead', async () => {
      type(trustedDevicesInput(), '11');

      await submit();

      expect(trustedUpdate).not.toHaveBeenCalled();
      expect(trustedDevicesInput().getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(trustedDevicesInput());
    });

    it('does not save an empty maximum', async () => {
      type(trustedDevicesInput(), '');

      await submit();

      expect(trustedUpdate).not.toHaveBeenCalled();
      expect(group().textContent).toContain('Ingresá un número entero de dispositivos');
    });

    it('keeps the rejected value next to the server message when it answers 400', async () => {
      trustedUpdate.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
      type(trustedDevicesInput(), '4');

      await submit();

      expect(trustedDevicesInput().value).toBe('4');
      expect(trustedDevicesInput().getAttribute('aria-invalid')).toBe('true');
      expect(group().textContent).toContain('El servidor no aceptó este valor.');
      expect(toast.error).toHaveBeenCalled();
    });

    it('explains that only an administrator can change it when the server answers 403', async () => {
      trustedUpdate.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
      type(trustedDevicesInput(), '4');

      await submit();

      expect(group().textContent).toContain(
        'Solo un administrador puede cambiar la configuración.',
      );
    });

    it('clears the server message as soon as the admin edits the value again', async () => {
      trustedUpdate.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
      type(trustedDevicesInput(), '4');
      await submit();

      type(trustedDevicesInput(), '3');

      expect(group().textContent).not.toContain('El servidor no aceptó este valor.');
    });

    it('reports a partial save when the settings are saved but the maximum is rejected', async () => {
      trustedUpdate.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
      choose(selects()[4], 'en-US');
      type(trustedDevicesInput(), '4');

      await submit();

      expect(toast.warning).toHaveBeenCalled();
      expect(group().textContent).toContain('El servidor no aceptó este valor.');
    });

    it('shows the generic message and keeps the value when the server fails unexpectedly', async () => {
      trustedUpdate.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
      type(trustedDevicesInput(), '4');

      await submit();

      expect(trustedDevicesInput().value).toBe('4');
      expect(trustedDevicesInput().getAttribute('aria-invalid')).toBe('true');
      expect(group().textContent).toContain('No se pudo guardar este valor.');
    });

    it('keeps the maximum saved when another setting is rejected while it is applied', async () => {
      const applied = settings.update.bind(settings);
      settings.update = <K extends SystemSettingKey>(
        key: K,
        value: SystemSettingValueMap[K],
      ): Observable<TypedSystemSetting<K>> =>
        key === 'SYS-02'
          ? throwError(() => new HttpErrorResponse({ status: 400 }))
          : applied(key, value);
      choose(selects()[1], 'UTC');
      type(trustedDevicesInput(), '4');

      await submit();
      button('Aplicar a toda la plataforma').click();
      await settle();

      expect(trustedUpdate.mock.calls).toEqual([[4]]);
      expect(trustedDevicesInput().value).toBe('4');
      expect(selects()[1].getAttribute('aria-invalid')).toBe('true');
      expect(toast.warning).toHaveBeenCalled();
    });

    it('drops the edit and its problem when the changes are discarded', () => {
      type(trustedDevicesInput(), '11');
      leave(trustedDevicesInput());

      button('Descartar cambios').click();
      fixture.detectChanges();

      expect(trustedDevicesInput().value).toBe('5');
      expect(trustedDevicesInput().getAttribute('aria-invalid')).toBeNull();
      expect(element.textContent).toContain('No hay cambios sin guardar.');
    });

    it('holds a navigation back while the maximum has unsaved changes', () => {
      type(trustedDevicesInput(), '3');

      expect(fixture.componentInstance.canLeave('/admin/parameters')).toBe(false);
    });

    it('follows the draft in the preview, and shows a dash while it is not valid', () => {
      type(trustedDevicesInput(), '7');
      expect(summary()).toContain('Dispositivos de confianza Hasta 7 por usuario');

      type(trustedDevicesInput(), '11');
      expect(summary()).toMatch(/Dispositivos de confianza\s*—/);
    });

    it('offers to retry inside its group when it cannot be loaded, and the rest still works', () => {
      trustedStored.set(undefined);
      fixture.detectChanges();

      expect(group().textContent).toContain(
        'No se pudo cargar el máximo de dispositivos de confianza.',
      );
      // Language, time zone, date format, number locale and time cycle: all still there.
      expect(selects().length).toBe(5);
      expect(summary()).toMatch(/Dispositivos de confianza\s*—/);

      button('Reintentar').click();
      expect(trustedReload).toHaveBeenCalled();
    });
  });

  describe('help', () => {
    const triggers = (): HTMLButtonElement[] =>
      Array.from(
        element.querySelectorAll<HTMLButtonElement>('app-help-hint button[aria-haspopup]'),
      );

    it('explains the screen and each group of settings, one help per heading', () => {
      // GIVEN / WHEN
      const labels = triggers().map(button => button.getAttribute('aria-label'));

      // THEN
      expect(labels).toEqual([
        'Ayuda: Configuración del sistema',
        'Ayuda: Parámetros globales',
        'Ayuda: Organización',
        'Ayuda: Vincular GitHub',
        'Ayuda: Vinculación de repositorios',
        'Ayuda: Idioma y región',
        'Ayuda: Formatos',
        'Ayuda: Período de los reportes',
      ]);
    });

    it('keeps each help beside its heading, out of headings, labels and group names', () => {
      // GIVEN
      const buttons = triggers();
      const groups = Array.from(element.querySelectorAll<HTMLFieldSetElement>('fieldset'));

      // WHEN / THEN
      for (const button of buttons) {
        expect(button.closest('h1, h2, h3, legend, label')).toBeNull();
      }

      expect(groups.map(group => group.getAttribute('aria-labelledby'))).toEqual([
        'h-settings-organization',
        'h-settings-global-git',
        'h-settings-git-link',
        'h-settings-trusted-devices',
        'h-settings-region',
        'h-settings-formats',
        'h-settings-reports',
      ]);

      for (const group of groups) {
        const labelledBy = group.getAttribute('aria-labelledby');
        const heading = element.querySelector(`#${labelledBy}`);
        expect(group.getAttribute('role')).toBe('group');
        expect(group.querySelector('legend')).toBeNull();
        // These groups have no contextual help definition approved by the person yet.
        if (labelledBy === 'h-settings-trusted-devices') {
          expect(heading?.nextElementSibling).toBeNull();
        } else {
          expect(heading?.nextElementSibling?.tagName).toBe('APP-HELP-HINT');
        }
      }
    });

    it('drops the descriptions under the headings: the helps carry them now', () => {
      // GIVEN / WHEN
      const hints = element.querySelector('.page-subtitle, .group-hint');
      const text = element.textContent;

      // THEN
      expect(hints).toBeNull();
      expect(text).not.toContain('Los cambios se aplican apenas los guardás');
    });
  });

  describe('preview', () => {
    const preview = (): string =>
      (element.querySelector('.summary .preview')?.textContent ?? '').replace(/\s+/g, ' ');

    it('shows how the saved settings look, beside the form', () => {
      expect(preview()).toContain('institucion.edu');
      expect(preview()).toContain('Español');
      expect(preview()).toContain('GMT-03:00 · Córdoba (Argentina)');
      expect(preview()).toContain('25/10/2026 14:45');
      expect(preview()).toContain('1.234.567,89');
      expect(preview()).toContain('30 días (entre 7 y 180)');
    });

    it('follows the draft as the admin changes it', () => {
      choose(selects()[2], 'yyyy-MM-dd HH:mm');
      choose(selects()[4], 'en-US');
      type(limitInputs()[1], '45');

      expect(preview()).toContain('2026-10-25 14:45');
      expect(preview()).toContain('1,234,567.89');
      expect(preview()).toContain('45 días (entre 7 y 180)');
    });

    it('hides the period while the limits are not valid', () => {
      type(limitInputs()[1], '500');

      expect(preview()).not.toContain('días (entre');
    });

    it('shows a dash for the domain preview while the domain is invalid or empty', async () => {
      const removeButtons = Array.from(
        element.querySelectorAll<HTMLButtonElement>('.domain-remove-btn'),
      );
      removeButtons[0].click();
      await settle();

      expect(preview()).toMatch(/Dominios institucionales\s*—/);
    });

    it('keeps the actions in the preview and asks outside it, so the preview never scrolls', async () => {
      choose(selects()[0], 'en');
      await submit();

      const summary = element.querySelector('.summary')!;
      expect(summary.contains(button('Guardar cambios'))).toBe(true);
      expect(confirmation()).not.toBeNull();
      expect(summary.contains(confirmation())).toBe(false);
    });
  });

  it('maps each failed save to the message the admin can act on', () => {
    expect(saveErrorKey(new HttpErrorResponse({ status: 400 }))).toBe(
      'admin.settings.errors.rejected',
    );
    expect(saveErrorKey(new HttpErrorResponse({ status: 403 }))).toBe(
      'admin.settings.errors.forbidden',
    );
    expect(saveErrorKey(new HttpErrorResponse({ status: 0 }))).toBe(
      'admin.settings.errors.network',
    );
    expect(saveErrorKey(new Error('boom'))).toBe('admin.settings.errors.unexpected');
  });

  it('maps the ApiError the interceptor throws the same way as the HttpErrorResponse', () => {
    const apiError = (status: number): ApiError => new ApiError({ status } as ProblemDetails, null);

    expect(saveErrorKey(apiError(400))).toBe('admin.settings.errors.rejected');
    expect(saveErrorKey(apiError(403))).toBe('admin.settings.errors.forbidden');
    expect(saveErrorKey(apiError(0))).toBe('admin.settings.errors.network');
    for (const status of [404, 409, 500]) {
      expect(saveErrorKey(apiError(status))).toBe('admin.settings.errors.unexpected');
    }
  });

  it('falls back to the generic message for a status without its own message', () => {
    for (const status of [404, 409, 500]) {
      expect(saveErrorKey(new HttpErrorResponse({ status }))).toBe(
        'admin.settings.errors.unexpected',
      );
    }
  });

  describe('dynamic capabilities of the creation drawer', () => {
    const capability = (
      param_key: string,
      parameter_type: 'COURSE' | 'SYSTEM',
      status = 'OFFERED',
    ): ParameterCapability => ({
      param_key,
      name: param_key,
      parameter_type,
      value_type: 'INTEGER',
      default_value: 1,
      readiness: 'READY',
      status,
      drift: false,
    });

    const openDrawer = (): ParameterCreateDrawerComponent => {
      Array.from(element.querySelectorAll<HTMLElement>('generic-button'))
        .find(button => button.textContent?.includes('Crear parámetro'))
        ?.click();
      fixture.detectChanges();
      return fixture.debugElement.query(By.directive(ParameterCreateDrawerComponent))
        .componentInstance as ParameterCreateDrawerComponent;
    };

    it('asks Backoffice for its capabilities only while the drawer is open', () => {
      const owner = parametersService.capabilitiesResource.mock.calls[0][0] as () =>
        string | undefined;

      expect(owner()).toBeUndefined();

      openDrawer();

      expect(owner()).toBe('T12_BACKOFFICE');
    });

    it('keeps the drawer owner and the page owner in sync, starting from Backoffice', () => {
      const drawer = openDrawer();

      expect(drawer.ownerMicroservice()).toBe('T12_BACKOFFICE');

      drawer.ownerMicroservice.set('T07_LLM');
      fixture.detectChanges();

      expect(
        (
          fixture.componentInstance as unknown as { capabilityOwner: () => string }
        ).capabilityOwner(),
      ).toBe('T07_LLM');
      const owner = parametersService.capabilitiesResource.mock.calls[0][0] as () =>
        string | undefined;
      expect(owner()).toBe('T07_LLM');
    });

    it('resets the owner to Backoffice every time the drawer is reopened', () => {
      const drawer = openDrawer();
      drawer.ownerMicroservice.set('T07_LLM');
      fixture.detectChanges();
      drawer.cancelled.emit();
      fixture.detectChanges();

      const reopened = openDrawer();

      expect(reopened.ownerMicroservice()).toBe('T12_BACKOFFICE');
    });

    it('hands the drawer the catalog version of the owner it asked for, and none while loading', () => {
      const drawer = openDrawer();

      expect(drawer.catalogVersion()).toBeNull();

      capabilitiesStub.status.set('resolved');
      capabilitiesStub.value.set({
        owner_microservice: 'T12_BACKOFFICE',
        catalog_version: 3,
        parameters: [],
        rejected: [],
      });
      fixture.detectChanges();

      expect(drawer.catalogVersion()).toBe(3);
    });

    it('hands the drawer only the offered system capabilities, with the screen classification locked', () => {
      const drawer = openDrawer();
      capabilitiesStub.status.set('resolved');
      capabilitiesStub.value.set({
        owner_microservice: 'T12_BACKOFFICE',
        catalog_version: 3,
        parameters: [
          capability('t12.system.timeout', 'SYSTEM'),
          capability('t12.system.old', 'SYSTEM', 'DEPRECATED'),
          capability('t12.course.limit', 'COURSE'),
        ],
        rejected: [{ param_key: 't12.bad', code: 'INVALID_RULES' }],
      });
      fixture.detectChanges();

      expect(drawer.capabilities().map(item => item.param_key)).toEqual(['t12.system.timeout']);
      expect(drawer.rejectedCapabilities()).toEqual([
        { param_key: 't12.bad', code: 'INVALID_RULES' },
      ]);
      expect(drawer.defaultClassification()).toBe('SYSTEM');
      expect(drawer.lockClassification()).toBe(true);
    });

    it('says the lookup is loading until it answers, and that it failed when it errors', () => {
      const drawer = openDrawer();

      expect(drawer.capabilitiesLoading()).toBe(true);
      expect(drawer.capabilitiesFailed()).toBe(false);

      capabilitiesStub.error.set(new Error('network unavailable'));
      fixture.detectChanges();

      expect(drawer.capabilitiesFailed()).toBe(true);
      expect(drawer.capabilitiesLoading()).toBe(false);
      expect(drawer.capabilities()).toEqual([]);
    });

    it('reloads the lookup when the drawer asks to retry', () => {
      const drawer = openDrawer();

      drawer.retryCapabilities.emit();

      expect(capabilitiesStub.reload).toHaveBeenCalledTimes(1);
    });
  });

  describe('parameter creation drawer integration', () => {
    it('opens and closes the create parameter drawer from header action', () => {
      // GIVEN
      const createBtn = Array.from(element.querySelectorAll<HTMLElement>('generic-button')).find(
        b => b.textContent?.includes('Crear parámetro'),
      );
      expect(createBtn).toBeDefined();

      // WHEN
      createBtn?.click();
      fixture.detectChanges();

      // THEN
      const drawerDebug = fixture.debugElement.query(By.directive(ParameterCreateDrawerComponent));
      expect(drawerDebug).toBeTruthy();
      const drawerInstance = drawerDebug.componentInstance as ParameterCreateDrawerComponent;
      expect(drawerInstance.open()).toBe(true);

      // WHEN: cancelled
      drawerInstance.cancelled.emit();
      fixture.detectChanges();

      // THEN
      expect(drawerInstance.open()).toBe(false);
    });

    it('submits parameter creation and displays success toast', () => {
      // GIVEN
      const payload: ParameterDefinitionRequest = {
        param_key: 'sys.cache.timeout',
        name: 'Cache Timeout',
        owner_microservice: 'T12_BACKOFFICE',
        parameter_type: 'SYSTEM',
        value_type: 'INTEGER',
        default_value: 3600,
      };

      const drawerDebug = fixture.debugElement.query(By.directive(ParameterCreateDrawerComponent));
      expect(drawerDebug).toBeTruthy();
      const drawerInstance = drawerDebug.componentInstance as ParameterCreateDrawerComponent;

      // WHEN
      drawerInstance.created.emit(payload);
      fixture.detectChanges();

      // THEN
      expect(parametersService.createParameter).toHaveBeenCalledWith(payload);
      expect(toast.success).toHaveBeenCalled();
      expect(drawerInstance.open()).toBe(false);
    });

    it('handles 409 conflict error when creating parameter with duplicate key', () => {
      // GIVEN
      parametersService.createParameter.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { message: 'Parameter definition already exists: sys.dup' },
            }),
        ),
      );
      const createBtn = Array.from(element.querySelectorAll<HTMLElement>('generic-button')).find(
        b => b.textContent?.includes('Crear parámetro'),
      );
      createBtn?.click();
      fixture.detectChanges();

      const payload: ParameterDefinitionRequest = {
        param_key: 'sys.dup',
        name: 'Duplicate',
        owner_microservice: 'T12_BACKOFFICE',
        parameter_type: 'SYSTEM',
        value_type: 'INTEGER',
        default_value: 1,
      };

      const drawerDebug = fixture.debugElement.query(By.directive(ParameterCreateDrawerComponent));
      const drawerInstance = drawerDebug.componentInstance as ParameterCreateDrawerComponent;

      // WHEN
      drawerInstance.created.emit(payload);
      fixture.detectChanges();

      // THEN
      expect(drawerInstance.requestError()).toContain('Ya existe una definición');
      expect(drawerInstance.open()).toBe(true);
    });

    it('handles 403 forbidden error when creating parameter without permissions', () => {
      // GIVEN
      parametersService.createParameter.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 403,
              error: { message: 'Forbidden' },
            }),
        ),
      );
      const createBtn = Array.from(element.querySelectorAll<HTMLElement>('generic-button')).find(
        b => b.textContent?.includes('Crear parámetro'),
      );
      createBtn?.click();
      fixture.detectChanges();

      const payload: ParameterDefinitionRequest = {
        param_key: 'sys.forbidden',
        name: 'Forbidden',
        owner_microservice: 'T12_BACKOFFICE',
        parameter_type: 'SYSTEM',
        value_type: 'INTEGER',
        default_value: 1,
      };

      const drawerDebug = fixture.debugElement.query(By.directive(ParameterCreateDrawerComponent));
      const drawerInstance = drawerDebug.componentInstance as ParameterCreateDrawerComponent;

      // WHEN
      drawerInstance.created.emit(payload);
      fixture.detectChanges();

      // THEN
      expect(drawerInstance.requestError()).toContain('No tenés permisos');
      expect(drawerInstance.open()).toBe(true);
    });
  });
});
