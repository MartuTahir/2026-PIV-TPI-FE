import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { describe, expect, it, vi, beforeEach } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CohortRole, CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { CohortFacade } from '../../../courses/data-access/cohort.facade';
import { HarborCourseSidebarComponent } from './harbor-course-sidebar.component';

function makeCohort(overrides: Partial<CourseCohortItem> = {}): CourseCohortItem {
  return {
    id: 'c-1',
    courseBaseName: 'Programación IV',
    shortDescription: 'Desarrollo avanzado de software',
    courseBaseShortDescription: 'Desarrollo avanzado de software',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-06-30',
    professorRole: CohortRole.Professor,
    settings: {
      color: '#3b82f6',
      modality: 'VIRTUAL',
      period: '1/3/2026 – 30/6/2026',
    },
    ...overrides,
  };
}

class CohortFacadeStub {
  readonly cohortsSignal = signal<CourseCohortItem[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal<unknown>(undefined);

  readonly cohorts = this.cohortsSignal;
  readonly isLoading = this.loading;
  readonly error = this.loadError;
  readonly pageSize = signal(10);
  setTab = vi.fn();
  reload = vi.fn();
}

class AccountingServiceStub {
  readonly userAccounting = {
    value: signal({
      courses: [
        {
          courseId: 'c-1',
          lives: 3,
          maxLives: 5,
          coins: 450,
          xp: 120,
          level: 2,
          currentXp: 120,
          levelXp: 200,
        },
      ],
    }),
  };
}

describe('HarborCourseSidebarComponent', () => {
  let fixture: ComponentFixture<HarborCourseSidebarComponent>;
  let facadeStub: CohortFacadeStub;
  let router: Router;

  beforeEach(async () => {
    facadeStub = new CohortFacadeStub();
    await TestBed.configureTestingModule({
      imports: [HarborCourseSidebarComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: CohortFacade, useValue: facadeStub },
        { provide: AccountingService, useValue: new AccountingServiceStub() },
        {
          provide: AuthService,
          useValue: { currentUser: signal({ id: 'u-1', email: 'student@utn.edu.ar' }) },
        },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(HarborCourseSidebarComponent);
  });

  it('shows the empty state when the student has no courses', () => {
    facadeStub.cohortsSignal.set([]);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('courses.harbor.sidebar.emptyTitle');
  });

  it('lists student course cards with gamification HUD and navigates to course and chat', () => {
    facadeStub.cohortsSignal.set([makeCohort()]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Programación IV');
    expect(root.textContent).toContain('Desarrollo avanzado de software');
    expect(root.textContent).toContain('3/5');
    expect(root.textContent).toContain('450');

    const navigate = vi.spyOn(router, 'navigate');
    const buttons = [...root.querySelectorAll('generic-button')] as HTMLElement[];
    expect(buttons.length).toBeGreaterThanOrEqual(2);

    // Primary action: enter course
    buttons[0].click();
    expect(navigate).toHaveBeenCalledWith(['/courses', 'c-1']);

    // Secondary action: open chat
    buttons[1].click();
    expect(navigate).toHaveBeenCalledWith(['/courses', 'c-1', 'chat']);
  });

  it('hides the panel from assistive tech in editor mode', () => {
    facadeStub.cohortsSignal.set([makeCohort()]);
    fixture.componentRef.setInput('editorHidden', true);
    fixture.detectChanges();

    const aside = (fixture.nativeElement as HTMLElement).querySelector('aside');
    expect(aside?.getAttribute('aria-hidden')).toBe('true');
  });

  it('makes the hidden panel non-focusable via inert', () => {
    facadeStub.cohortsSignal.set([makeCohort()]);
    fixture.componentRef.setInput('editorHidden', true);
    fixture.detectChanges();

    const aside = (fixture.nativeElement as HTMLElement).querySelector('aside');
    expect(aside?.hasAttribute('inert')).toBe(true);
    for (const button of [...(aside?.querySelectorAll('button') ?? [])]) {
      expect(button.closest('[inert]')).not.toBeNull();
    }

    fixture.componentRef.setInput('editorHidden', false);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('aside')?.hasAttribute('inert'),
    ).toBe(false);
  });

  it('toggles mobile drawer state and updates accessibility attributes', () => {
    facadeStub.cohortsSignal.set([makeCohort()]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const aside = root.querySelector('aside');
    const toggleBtn = root.querySelector<HTMLButtonElement>('button.sidebar-mobile-toggle');

    expect(aside?.classList.contains('is-mobile-collapsed')).toBe(true);
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');

    toggleBtn?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.mobileExpanded()).toBe(true);
    expect(aside?.classList.contains('is-mobile-collapsed')).toBe(false);
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('true');

    toggleBtn?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.mobileExpanded()).toBe(false);
    expect(aside?.classList.contains('is-mobile-collapsed')).toBe(true);
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');
  });
});
