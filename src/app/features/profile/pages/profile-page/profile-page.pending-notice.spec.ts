import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MeResponse } from '../../../../core/models/auth.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { WhitelistRequest } from '../../../admin/data-access/admin-users.model';
import { GitLinkService } from '../../../onboarding/data-access/git-link.service';
import { ProfileService } from '../../data-access/profile.service';
import { PersonalPreferencesService } from '../../../notifications/data-access/services/personal-preferences.service';
import { ProfilePageComponent } from './profile-page.component';

const ME: MeResponse = {
  id: 'u-1',
  firstNames: 'Ana',
  lastNames: 'Perez',
  email: 'ana@frc.utn.edu.ar',
  role: 'ADMIN',
  accountStatus: 'ACTIVE',
  mustChangePassword: false,
  firstLogin: false,
  guidedTourCompleted: true,
  emailVerified: true,
};

function request(status: WhitelistRequest['status']): WhitelistRequest {
  return { id: status, email: `${status.toLowerCase()}@frc.utn.edu.ar`, status };
}

describe('ProfilePageComponent pending access notice', () => {
  let fixture: ComponentFixture<ProfilePageComponent>;

  function render(requests: WhitelistRequest[]): HTMLElement {
    TestBed.configureTestingModule({
      imports: [ProfilePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ProfileService,
          useValue: {
            me: (): Observable<MeResponse> => of(ME),
            myEnrollments: (): Observable<never[]> => of([]),
            whitelistRequests: (): Observable<WhitelistRequest[]> => of(requests),
            notificationPreferences: (): Observable<{ preferences: [] }> => of({ preferences: [] }),
            updateNotificationPreference: (): Observable<{
              preferences: { key: string; enabled: boolean }[];
            }> => of({ preferences: [] }),
            profileDetailsResource: (): object => ({
              hasValue: (): boolean => false,
              value: (): undefined => undefined,
              set: (): void => undefined,
            }),
          },
        },
        {
          provide: GitLinkService,
          useValue: { list: (): Observable<never[]> => of([]), takeNotice: (): null => null },
        },
        { provide: AuthService, useValue: { logout: (): Observable<void> => of(undefined) } },
        {
          provide: PermissionsService,
          useValue: { can: (capability: string): boolean => capability === 'manageWhitelist' },
        },
        {
          provide: PersonalPreferencesService,
          useValue: {
            createPreferencesResource: () => ({
              value: () => ({
                telegram_linked: false,
                discord_linked: false,
                telegram_categories: [],
                discord_categories: [],
              }),
              isLoading: () => false,
              reload: vi.fn(),
            }),
            getPreferences: () => of({}),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(ProfilePageComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function notice(root: HTMLElement): string {
    return root.querySelector('#profile-access-title')?.parentElement?.textContent ?? '';
  }

  it('shows a zero badge when there are no pending requests', () => {
    const root = render([request('APPROVED')]);

    const panel = root.querySelector('#profile-access-title')?.parentElement;

    expect(notice(root)).toContain('0');
    expect(notice(root)).toContain('No hay solicitudes pendientes.');
    expect(panel?.querySelector('generic-badge')).not.toBeNull();
  });

  it('keeps the count badge when there are pending requests', () => {
    const root = render([request('PENDING'), request('PENDING'), request('REJECTED')]);
    const text = notice(root);

    expect(text).toContain('2');
    expect(text).toContain('solicitudes pendientes');
    expect(text).not.toContain('No hay solicitudes pendientes.');
  });
});
