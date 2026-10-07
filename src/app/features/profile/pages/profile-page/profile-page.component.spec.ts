import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MeResponse } from '../../../../core/models/auth.model';
import { GitLinkService } from '../../../onboarding/data-access/git-link.service';
import { ProfileService } from '../../data-access/profile.service';
import { ProfilePageComponent } from './profile-page.component';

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

  beforeEach(() => {
    logoutCalls = 0;

    TestBed.configureTestingModule({
      imports: [ProfilePageComponent],
      providers: [
        provideRouter([{ path: 'login', component: LoginRouteStub }]),
        provideSpanishI18n(),
        {
          provide: ProfileService,
          useValue: {
            me: (): Observable<MeResponse> => of(me),
            myEnrollments: (): Observable<never[]> => of([]),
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
        {
          provide: AuthService,
          useValue: {
            logout: (): Observable<void> => {
              logoutCalls += 1;
              return of(undefined);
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
});
