import { HttpResourceRef } from '@angular/common/http';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MeResponse, TermsOfServiceDocument } from '../../../../core/models/auth.model';
import { ApiError } from '../../../../core/models/problem-details.model';
import { GitLinkService } from '../../../onboarding/data-access/git-link.service';
import { ProfileService } from '../../data-access/profile.service';
import { NotificationPreferenceKey } from '../../data-access/notification-preferences.service';
import { TermsService } from '../../../auth/data-access/terms.service';
import { ProfilePageComponent } from './profile-page.component';
import { vi } from 'vitest';
import { GenericSwitch } from '@2026-p4-fe/ui';

/** `TermsAcceptanceComponent`/`TermsHistoryComponent`/`MyTermsHistoryComponent` have their own specs. */
function stubTermsService(): TermsService {
  const emptyPage = {
    data: [],
    pagination: { page: 0, pageSize: 10, totalItems: 0, totalPages: 0 },
    success: true,
    timestamp: '2026-01-01T00:00:00Z',
  };
  const resource = {
    value: (): TermsOfServiceDocument | undefined => undefined,
    isLoading: (): boolean => true,
    error: (): unknown => undefined,
  };
  const pageResource = {
    value: () => emptyPage,
    isLoading: (): boolean => false,
    error: (): unknown => undefined,
  };
  return {
    currentTermsResource: (): HttpResourceRef<TermsOfServiceDocument | undefined> =>
      resource as unknown as HttpResourceRef<TermsOfServiceDocument | undefined>,
    versionResource: (): HttpResourceRef<TermsOfServiceDocument | undefined> =>
      resource as unknown as HttpResourceRef<TermsOfServiceDocument | undefined>,
    historyResource: (): unknown => pageResource,
    myHistoryResource: (): unknown => pageResource,
    revokeTerms: (): Observable<void> => of(undefined),
  } as unknown as TermsService;
}

@Component({ standalone: true, template: '' })
class LoginRouteStub {}

const me: MeResponse = {
  id: 'u-1',
  firstNames: 'Ana',
  lastNames: 'Perez',
  email: 'ana@frc.utn.edu.ar',
  role: 'STUDENT',
  accountStatus: 'ACTIVE',
  mustChangePassword: false,
  firstLogin: false,
  guidedTourCompleted: true,
  emailVerified: true,
};

describe('ProfilePageComponent logout confirmation', () => {
  let fixture: ComponentFixture<ProfilePageComponent>;
  let host: HTMLElement;
  let logoutCalls: number;
  let shellAvatars: (string | null)[];
  let notificationPreferences: {
    get: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    logoutCalls = 0;
    shellAvatars = [];
    notificationPreferences = {
      get: vi.fn(() => of({ preferences: [] })),
      update: vi.fn(() =>
        of({ preferences: [{ key: 'STAFF_ACCESS_REQUESTED' as const, enabled: false }] }),
      ),
    };

    TestBed.configureTestingModule({
      imports: [ProfilePageComponent],
      providers: [
        provideRouter([{ path: 'login', component: LoginRouteStub }]),
        provideSpanishI18n(),
        {
          provide: ProfileService,
          useValue: {
            me: (): Observable<MeResponse> => of(me),
            uploadAvatar: (): Observable<MeResponse> =>
              of({ ...me, avatarUrl: 'https://files.example/ana.png' }),
            deleteAvatar: (): Observable<void> => of(undefined),
            myEnrollments: (): Observable<never[]> => of([]),
            notificationPreferences: () =>
              (notificationPreferences.get as () => Observable<{ preferences: [] }>)(),
            updateNotificationPreference: (key: NotificationPreferenceKey, enabled: boolean) =>
              (
                notificationPreferences.update as (
                  preferenceKey: NotificationPreferenceKey,
                  isEnabled: boolean,
                ) => Observable<{ preferences: { key: string; enabled: boolean }[] }>
              )(key, enabled),
            // The extended profile is not under test here: a resource without a value.
            profileDetailsResource: (): object => ({
              hasValue: (): boolean => false,
              value: (): undefined => undefined,
              set: (): void => undefined,
            }),
          },
        },
        {
          provide: GitLinkService,
          useValue: {
            list: (): Observable<never[]> => of([]),
            takeNotice: (): null => null,
          },
        },
        { provide: TermsService, useValue: stubTermsService() },
        {
          provide: AuthService,
          useValue: {
            logout: (): Observable<void> => {
              logoutCalls += 1;
              return of(undefined);
            },
            setAvatarUrl: (url: string | null): void => {
              shellAvatars.push(url);
            },
          },
        },
      ],
    });

    fixture = TestBed.createComponent(ProfilePageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  function findButton(text: string, root: ParentNode = host): HTMLButtonElement | undefined {
    return Array.from(root.querySelectorAll('button')).find(
      button => button.textContent?.trim() === text,
    );
  }

  /** The logout lives in the security tab, so the tests open it first. */
  function openSecurityTab(): void {
    const tab = Array.from(host.querySelectorAll<HTMLElement>('[role="tab"], button')).find(item =>
      item.textContent?.includes('Seguridad y sesión'),
    );
    tab?.click();
    fixture.detectChanges();
  }

  function clickButton(text: string): void {
    findButton(text)?.click();
    fixture.detectChanges();
  }

  it('tells the shell about the photo it uploads and removes', () => {
    const page = fixture.componentInstance as unknown as {
      changePhoto(file: File): void;
      removePhoto(): void;
    };

    page.changePhoto(new File(['x'], 'ana.png', { type: 'image/png' }));
    page.removePhoto();

    expect(shellAvatars).toEqual(['https://files.example/ana.png', null]);
  });

  it('asks for confirmation and keeps the session when cancelled', () => {
    openSecurityTab();
    clickButton('Cerrar sesión');

    expect(host.querySelector('[role="dialog"]')).not.toBeNull();
    expect(logoutCalls).toBe(0);

    clickButton('Cancelar');

    expect(logoutCalls).toBe(0);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it('logs out only after the confirmation', () => {
    openSecurityTab();
    clickButton('Cerrar sesión');

    const dialog = host.querySelector('[role="dialog"]');
    if (!dialog) {
      throw new Error('confirmation dialog was not opened');
    }
    findButton('Cerrar sesión', dialog)?.click();
    fixture.detectChanges();

    expect(logoutCalls).toBe(1);
  });

  it('loads three enabled notification preferences and updates only the selected key', () => {
    openSecurityTab();
    expect(notificationPreferences.get.mock.calls.length).toBe(1);
    expect(host.textContent).toContain('Solicitudes de acceso pendientes');
    expect(host.textContent).toContain('Solicitudes aprobadas');
    expect(host.textContent).toContain('Solicitudes rechazadas');

    const switches = fixture.debugElement.queryAll(By.css('generic-switch'));
    expect(switches.length).toBe(3);
    expect((switches[0].componentInstance as GenericSwitch).checked()).toBe(true);
    switches[0].triggerEventHandler('checkedChange', false);
    fixture.detectChanges();
    expect(notificationPreferences.update).toHaveBeenCalledWith('STAFF_ACCESS_REQUESTED', false);
  });

  it('renders a typed validation problem when a preference update fails', () => {
    openSecurityTab();
    notificationPreferences.update.mockReturnValue(
      throwError(
        () =>
          new ApiError(
            {
              type: 'https://tpi.utn.frc/errors/validation',
              title: 'Invalid preference',
              status: 400,
              detail: '',
              instance: '',
              requestId: 'request-1',
            },
            'validation',
          ),
      ),
    );
    fixture.debugElement
      .query(By.css('generic-switch'))
      .triggerEventHandler('checkedChange', false);
    fixture.detectChanges();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo guardar la preferencia',
    );
  });
});
