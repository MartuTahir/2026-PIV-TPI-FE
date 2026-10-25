import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MeResponse } from '../../../../core/models/auth.model';
import { TermsService } from '../../../auth/data-access/terms.service';
import { GitLinkService } from '../../../onboarding/data-access/git-link.service';
import { ProfileService, StudentEnrollment } from '../../data-access/profile.service';
import { PersonalPreferencesService } from '../../../notifications/data-access/services/personal-preferences.service';
import { ProfilePageComponent } from './profile-page.component';

const ME = {
  id: 'u-1',
  firstNames: 'Ana',
  lastNames: 'Perez',
  email: 'ana@frc.utn.edu.ar',
  role: 'STUDENT',
} as MeResponse;

/** The terms resources are not under test: settled and empty, so `whenStable` waits only for the courses. */
const TERMS_RESOURCE = {
  value: (): undefined => undefined,
  hasValue: (): boolean => false,
  isLoading: (): boolean => false,
  error: (): undefined => undefined,
  reload: (): boolean => true,
};

const ENROLLMENT: StudentEnrollment = {
  enrollmentId: 'e-1',
  cohortId: 'cohort-7',
  courseBaseName: 'Programación IV',
  cohortStatus: 'ACTIVE',
  startDate: '2026-03-02',
  endDate: '2026-07-31',
};

describe('ProfilePageComponent student courses', () => {
  let fixture: ComponentFixture<ProfilePageComponent>;
  let myEnrollments: Mock<() => Observable<StudentEnrollment[]>>;
  let profileMe: Mock<() => Observable<MeResponse>>;

  afterEach(() => TestBed.resetTestingModule());

  async function render(first: Observable<StudentEnrollment[]>): Promise<HTMLElement> {
    myEnrollments = vi.fn(() => first);
    profileMe = vi.fn(() => of(ME));
    TestBed.configureTestingModule({
      imports: [ProfilePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ProfileService,
          useValue: {
            me: (): Observable<MeResponse> => profileMe(),
            myEnrollments: (): Observable<StudentEnrollment[]> => myEnrollments(),
            notificationPreferences: (): Observable<{ preferences: [] }> => of({ preferences: [] }),
            updateNotificationPreference: (): Observable<{ preferences: [] }> =>
              of({ preferences: [] }),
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
        {
          provide: TermsService,
          useValue: {
            currentTermsResource: (): object => TERMS_RESOURCE,
            versionResource: (): object => TERMS_RESOURCE,
          },
        },
        { provide: AuthService, useValue: { logout: (): Observable<void> => of(undefined) } },
        {
          provide: PersonalPreferencesService,
          useValue: {
            createPreferencesResource: (): object => ({
              value: (): object => ({
                telegram_linked: false,
                discord_linked: false,
                telegram_categories: [],
                discord_categories: [],
              }),
              isLoading: (): boolean => false,
              reload: vi.fn(),
            }),
            getPreferences: (): Observable<object> => of({}),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(ProfilePageComponent);
    await settle();
    return fixture.nativeElement as HTMLElement;
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function panel(root: HTMLElement): HTMLElement | null {
    return root.querySelector('app-profile-courses-panel');
  }

  it('says the courses failed and reads only them again from the retry button', async () => {
    const root = await render(throwError(() => new Error('course unavailable')));

    const callout = panel(root)?.querySelector('generic-callout');
    expect(callout?.textContent).toContain('No pudimos traer tus cursos');

    myEnrollments.mockReturnValue(of([ENROLLMENT]));
    Array.from(callout?.querySelectorAll('button') ?? [])
      .find(button => button.textContent?.trim() === 'Reintentar')
      ?.click();
    await settle();

    expect(myEnrollments).toHaveBeenCalledTimes(2);
    expect(profileMe).toHaveBeenCalledTimes(1);
    expect(panel(root)?.querySelector('generic-callout')).toBeNull();
    expect(panel(root)?.textContent).toContain('Programación IV');
  });

  it('keeps the normal empty message when the student has no courses', async () => {
    const root = await render(of([]));

    expect(panel(root)?.querySelector('generic-callout')).toBeNull();
    expect(panel(root)?.textContent).toContain(
      'Todavía no estás inscripto en ningún curso activo.',
    );
  });
});
