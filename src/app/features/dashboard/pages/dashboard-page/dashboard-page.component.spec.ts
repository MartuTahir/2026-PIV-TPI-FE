import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { CourseCohortPageResponse } from '../../../courses/data-access/course-cohort.models';
import { DashboardService } from '../../data-access/dashboard.service';
import { DashboardPageComponent } from './dashboard-page.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

const PAGE: CourseCohortPageResponse = {
  content: [
    {
      id: 'cohort-prog4',
      courseBaseName: 'Programación IV',
      status: 'ACTIVE',
      startDate: '2026-03-02',
      endDate: '2026-07-31',
      professorRole: 'PROFESSOR',
    },
  ],
  page: 0,
  size: 10,
  totalElements: 1,
  totalPages: 1,
};

describe('DashboardPageComponent', () => {
  let fixture: ComponentFixture<DashboardPageComponent>;
  let enabled: () => boolean;
  const value = signal<CourseCohortPageResponse | undefined>(undefined);
  const isLoading = signal(false);
  const error = signal<unknown>(undefined);

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function create(roles: Role[]): void {
    TestBed.configureTestingModule({
      imports: [DashboardPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: TokenStoreService,
          useValue: {
            hasAnyRole: (allowed: Role[]): boolean => roles.some(r => allowed.includes(r)),
          },
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: (): { firstName: string; lastName: string } => ({
              firstName: 'Ada',
              lastName: 'Lovelace',
            }),
          },
        },
        {
          provide: DashboardService,
          useValue: {
            activeCohorts: (isEnabled: () => boolean): unknown => {
              enabled = isEnabled;
              return { value, isLoading, error, reload: vi.fn() };
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(DashboardPageComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    value.set(PAGE);
    isLoading.set(false);
    error.set(undefined);
  });

  it('shows a student their real cohorts and an empty timeline', () => {
    create(['STUDENT']);

    expect(enabled()).toBe(true);
    expect(element().textContent).toContain('Programación IV');
    expect(element().textContent).not.toContain('mar 2026 – jul 2026');
    expect(element().textContent).toContain('Sin vencimientos');
    expect(element().querySelector('.timeline-list')).toBeNull();
  });

  it('opens the course of the clicked cohort', () => {
    create(['STUDENT']);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    element().querySelector<HTMLElement>('.recent-card generic-button.enter button')?.click();

    expect(navigate).toHaveBeenCalledWith(['/courses', 'cohort-prog4', 'general']);
  });

  it('opens Adventure Mode of the clicked cohort', () => {
    create(['STUDENT']);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    element().querySelector<HTMLElement>('.recent-card generic-button.roadmap button')?.click();

    expect(navigate).toHaveBeenCalledWith(['/roadmap/play', 'cohort-prog4']);
  });

  it('shows the loading and error states', () => {
    create(['STUDENT']);

    isLoading.set(true);
    fixture.detectChanges();
    expect(element().querySelector('generic-spinner')).not.toBeNull();

    isLoading.set(false);
    error.set(new Error('boom'));
    fixture.detectChanges();
    expect(element().querySelector('generic-callout')).not.toBeNull();
    expect(element().querySelector('app-recent-courses')).toBeNull();
  });

  for (const role of ['PROFESSOR', 'GESTOR', 'ADMIN'] satisfies Role[]) {
    it(`gives ${role} no student content and sends no cohorts request`, () => {
      create([role]);

      expect(enabled()).toBe(false);
      expect(element().querySelector('app-recent-courses')).toBeNull();
      expect(element().querySelector('app-home-timeline')).toBeNull();
      expect(element().textContent).toContain('Tu inicio todavía no tiene resumen');
    });
  }
});
