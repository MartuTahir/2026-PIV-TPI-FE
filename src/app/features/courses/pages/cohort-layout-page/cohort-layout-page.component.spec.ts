import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AuthService } from '../../../../core/auth/auth.service';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CohortLayoutPageComponent } from './cohort-layout-page.component';

describe('CohortLayoutPageComponent', () => {
  let fixture: ComponentFixture<CohortLayoutPageComponent>;
  let facade: CohortContextFacade;
  let router: Router;

  const mockCohort: CourseCohortDetail = {
    id: 'cohort-300',
    courseBaseId: 'base-1',
    courseBaseName: 'Base de Datos I',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    invitationCode: 'BD-2026',
    professorRole: 'PROFESSOR',
  };

  const authStub = {
    currentUser: signal({
      id: 'prof-1',
      email: 'prof@utn.edu.ar',
      firstName: 'Profesor',
      lastName: 'Prueba',
      role: 'teacher',
    }),
  };

  const accountingStub = {
    userAccounting: {
      value: signal({ userId: 'prof-1', courses: [] }),
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortLayoutPageComponent],
      providers: [
        provideSpanishI18n(),
        CohortContextFacade,
        provideRouter([]),
        { provide: AuthService, useValue: authStub },
        { provide: AccountingService, useValue: accountingStub },
      ],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    router = TestBed.inject(Router);

    fixture = TestBed.createComponent(CohortLayoutPageComponent);
  });

  it('renders loading spinner when loading and no cohort is present', () => {
    facade.isLoading.set(true);
    facade.cohort.set(null);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('generic-spinner')).toBeTruthy();
  });

  it('renders error callout when error occurs', () => {
    facade.isLoading.set(false);
    facade.cohort.set(null);
    facade.error.set('No se pudo conectar con el servidor');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('generic-callout')).toBeTruthy();
    expect(compiled.textContent).toContain('No se pudo conectar con el servidor');
  });

  it('renders header, navigation and main outlet when cohort is loaded', () => {
    facade.isLoading.set(false);
    facade.error.set(null);
    facade.setCohort(mockCohort);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-cohort-professor-header')).toBeTruthy();
    expect(compiled.querySelector('app-cohort-professor-nav')).toBeTruthy();
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
    expect(compiled.textContent).toContain('Base de Datos I');
  });

  it('explains in text that the access is read-only when the membership cannot write', () => {
    facade.setCohort(mockCohort);
    facade.setMembership({
      courseCohortId: mockCohort.id,
      role: 'PROFESSOR_READ_ONLY',
      canRead: true,
      canWrite: false,
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Acceso de solo lectura');
    expect(compiled.textContent).toContain('no modificarla');
  });

  it('explains that an archived cohort can no longer be changed (CA6)', () => {
    facade.setCohort({ ...mockCohort, status: 'ARCHIVED' });
    facade.setMembership({
      courseCohortId: mockCohort.id,
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Cohorte archivada');
    expect(compiled.textContent).toContain('ya no se puede');
    expect(compiled.textContent).not.toContain('Acceso de solo lectura');
  });

  it('does not show the read-only notice when the membership can write', () => {
    facade.setCohort(mockCohort);
    facade.setMembership({
      courseCohortId: mockCohort.id,
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('Acceso de solo lectura');
  });

  it('opens the worlds of the cohort roadmap from the roadmap button, for every role', () => {
    let lastNavigated: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      lastNavigated = [...commands];
      return Promise.resolve(true);
    };
    facade.setCohort(mockCohort);
    facade.setMembership({
      courseCohortId: mockCohort.id,
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });

    fixture.componentInstance.openRoadmap(mockCohort.id);

    expect(lastNavigated).toEqual(['/roadmap/play', 'cohort-300']);
  });

  it('navigates back to /courses when goBack is called', () => {
    let lastNavigated: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      lastNavigated = [...commands];
      return Promise.resolve(true);
    };

    const component = fixture.componentInstance;
    component.goBack();

    expect(lastNavigated).toEqual(['/courses']);
  });
});
