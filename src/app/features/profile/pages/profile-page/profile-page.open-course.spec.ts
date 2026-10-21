import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MeResponse, Role } from '../../../../core/models/auth.model';
import { GitLinkService } from '../../../onboarding/data-access/git-link.service';
import { ProfileService } from '../../data-access/profile.service';
import { PersonalPreferencesService } from '../../../notifications/data-access/services/personal-preferences.service';
import { ProfilePageComponent } from './profile-page.component';

@Component({ standalone: true, template: '' })
class PageStub {}

function setUp(role: Role): {
  openCourse(cohortId: string): void;
  navigate: ReturnType<typeof vi.fn>;
} {
  const me = {
    id: 'u-1',
    firstNames: 'Ana',
    lastNames: 'Perez',
    email: 'a@b.c',
    role,
  } as MeResponse;
  TestBed.configureTestingModule({
    imports: [ProfilePageComponent],
    providers: [
      provideRouter([
        { path: 'courses/:cohortId', component: PageStub },
        { path: 'roadmap/play/:id', component: PageStub },
      ]),
      provideSpanishI18n(),
      {
        provide: ProfileService,
        useValue: {
          me: (): Observable<MeResponse> => of(me),
          myEnrollments: (): Observable<never[]> => of([]),
          notificationPreferences: () => of({ preferences: [] }),
          updateNotificationPreference: () =>
            of({ preferences: [{ key: 'STAFF_ACCESS_REQUESTED', enabled: true }] }),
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
  const fixture = TestBed.createComponent(ProfilePageComponent);
  fixture.detectChanges();
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  return {
    openCourse: (cohortId: string): void =>
      (fixture.componentInstance as unknown as { openCourse(id: string): void }).openCourse(
        cohortId,
      ),
    navigate,
  };
}

describe('ProfilePageComponent openCourse', () => {
  it('sends a student to the course world in the roadmap, where students can enter', () => {
    const page = setUp('STUDENT');
    page.openCourse('c-7');

    expect(page.navigate).toHaveBeenCalledWith(['/roadmap/play', 'c-7']);
    TestBed.resetTestingModule();
  });

  it('keeps teaching roles on the course management page under /courses', () => {
    const page = setUp('PROFESSOR');
    page.openCourse('c-7');

    expect(page.navigate).toHaveBeenCalledWith(['/courses', 'c-7']);
    TestBed.resetTestingModule();
  });
});
