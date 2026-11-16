import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MeResponse } from '../../../../core/models/auth.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { GitLinkService } from '../../../onboarding/data-access/git-link.service';
import {
  ProfileDetails,
  UpdateProfileDetailsRequest,
} from '../../data-access/profile-details.models';
import { ProfileService } from '../../data-access/profile.service';
import { PersonalPreferencesService } from '../../../notifications/data-access/services/personal-preferences.service';
import { ProfilePageComponent } from './profile-page.component';

const ME: MeResponse = {
  id: 'u-1',
  firstNames: 'Ana',
  lastNames: 'Perez',
  legajo: '12345',
  email: 'ana@frc.utn.edu.ar',
  role: 'STUDENT',
  accountStatus: 'ACTIVE',
  mustChangePassword: false,
  firstLogin: false,
  guidedTourCompleted: true,
  emailVerified: true,
};

const DETAILS: ProfileDetails = {
  country: 'AR',
  city: 'Córdoba',
  timeZone: 'America/Argentina/Cordoba',
  description: 'Estudiante de la TUP',
  emailVisibleToCourse: false,
  firstAccessAt: null,
  lastAccessAt: null,
  workplace: null,
  socialLinks: [],
};

class DetailsResourceStub {
  private readonly current = signal<ProfileDetails | undefined>(DETAILS);

  hasValue = (): boolean => this.current() !== undefined;
  value = (): ProfileDetails | undefined => this.current();
  set = (value: ProfileDetails): void => this.current.set(value);
}

class ProfileServiceStub {
  readonly resource = new DetailsResourceStub();

  me(): Observable<MeResponse> {
    return of(ME);
  }

  myEnrollments(): Observable<never[]> {
    return of([]);
  }

  profileDetailsResource(): DetailsResourceStub {
    return this.resource;
  }

  updateProfileDetails(body: UpdateProfileDetailsRequest): Observable<ProfileDetails> {
    return of({ ...DETAILS, ...body });
  }

  notificationPreferences(): Observable<{ preferences: [] }> {
    return of({ preferences: [] });
  }
}

describe('ProfilePageComponent (leaving with unsaved edits)', () => {
  let fixture: ComponentFixture<ProfilePageComponent>;
  let host: HTMLElement;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [ProfilePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: ProfileService, useValue: new ProfileServiceStub() },
        {
          provide: GitLinkService,
          useValue: { list: (): Observable<never[]> => of([]), takeNotice: (): null => null },
        },
        { provide: AuthService, useValue: { logout: (): Observable<void> => of(undefined) } },
        { provide: PermissionsService, useValue: { can: (): boolean => false } },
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
    host = fixture.nativeElement as HTMLElement;
  }

  function buttonByText(text: string): HTMLElement {
    const found = Array.from(host.querySelectorAll<HTMLElement>('generic-button')).find(button =>
      button.textContent?.includes(text),
    );
    if (!found) throw new Error(`No button with text "${text}"`);
    return found;
  }

  function type(selector: string, value: string): void {
    const field = host.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
    if (!field) throw new Error(`No field ${selector}`);
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function openDetails(): void {
    buttonByText('Editar datos').click();
    fixture.detectChanges();
  }

  function openBio(): void {
    buttonByText('Editar descripción').click();
    fixture.detectChanges();
  }

  function leaveModalOpen(): boolean {
    return host.querySelector('[role="alertdialog"]') !== null;
  }

  function modalButton(text: string): HTMLElement {
    const found = Array.from(
      host.ownerDocument.querySelectorAll<HTMLElement>('[role="alertdialog"] button'),
    ).find(button => button.textContent?.includes(text));
    if (!found) throw new Error(`No modal button "${text}"`);
    return found;
  }

  it('leaves right away, without asking, when no editor is open', () => {
    setUp();

    expect(fixture.componentInstance.canLeave()).toBe(true);
    expect(leaveModalOpen()).toBe(false);
  });

  it('leaves right away when the details editor is open but nothing was typed', () => {
    setUp();
    openDetails();

    expect(fixture.componentInstance.canLeave()).toBe(true);
  });

  it('leaves right away when the bio editor is open but nothing was typed', () => {
    setUp();
    openBio();
    expect(fixture.componentInstance.canLeave()).toBe(true);
  });

  it('asks before leaving with a changed detail, and drops it when the person confirms', async () => {
    setUp();
    openDetails();
    type('#profile-workplace', 'UTN FRC');

    const decision = fixture.componentInstance.canLeave();
    fixture.detectChanges();

    expect(decision).toBeInstanceOf(Promise);
    expect(host.ownerDocument.body.textContent).toContain('Salir sin guardar');
    modalButton('Salir sin guardar').click();
    fixture.detectChanges();

    await expect(decision).resolves.toBe(true);
  });

  it('asks before leaving with a changed bio, and keeps the page when the person cancels', async () => {
    setUp();
    openBio();
    type('textarea', 'Otra descripción');

    const decision = fixture.componentInstance.canLeave();
    fixture.detectChanges();
    modalButton('Seguir editando').click();
    fixture.detectChanges();

    await expect(decision).resolves.toBe(false);
    expect(host.querySelector('textarea')!.value).toBe('Otra descripción');
  });

  it('is pristine again after a successful save', () => {
    setUp();
    openDetails();
    type('#profile-workplace', 'UTN FRC');
    host.querySelector('form')?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(host.querySelector('form')).toBeNull();
    expect(fixture.componentInstance.canLeave()).toBe(true);
  });
});
