import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { CohortFacade } from '../../data-access/cohort.facade';
import { CohortMembership } from '../../data-access/cohort-membership.model';
import { CohortMembershipService } from '../../data-access/cohort-membership.service';
import { CourseCohortResponse } from '../../data-access/course-base.models';
import { CourseCohortItem } from '../../data-access/course-cohort.models';
import { CoursesService } from '../../data-access/courses.service';
import { CourseDetailPageComponent } from './course-detail-page.component';

describe('CourseDetailPageComponent', () => {
  let component: CourseDetailPageComponent;
  let fixture: ComponentFixture<CourseDetailPageComponent>;
  let compiled: HTMLElement;
  let router: Router;

  const mockCohortItem: CourseCohortItem = {
    id: 'cohort-101',
    courseBaseName: 'Programación Web Frontend',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    professorRole: 'WRITE',
    invitationCode: 'FRONT-2026',
  };

  const coursesServiceStub = {
    getInstitutionByName: (): Observable<{ id: string; name: string }> =>
      of({ id: 'institution-1', name: 'UTN' }),
    getCourseBasesByInstitution: (): Observable<{ id: string; name: string }[]> =>
      of([{ id: 'cb-1', name: 'Programación Web Frontend' }]),
    createCourseCohort: (): Observable<CourseCohortResponse> =>
      of({
        id: 'cohort-101',
        courseBaseId: 'cb-1',
        status: 'ACTIVE',
        startDate: '2026-03-01',
        endDate: '2026-07-15',
      } as CourseCohortResponse),
    regenerateInvitationCode: (): Observable<CourseCohortResponse> =>
      of({
        id: 'cohort-101',
        invitationCode: 'NEW-CODE-999',
      } as CourseCohortResponse),
    deactivateCourseCohort: (): Observable<void> => of(undefined),
    getProfessors: (): Observable<{ id: string; name: string }[]> =>
      of([{ id: 'prof-1', name: 'Prof. Casamayor' }]),
  };

  const cohortFacadeStub = {
    cohorts: (): CourseCohortItem[] => [mockCohortItem],
    isLoading: (): boolean => false,
    error: (): null => null,
    reload: (): boolean => true,
  };

  const membershipServiceStub = {
    canWrite: true,
    getMembershipCalls: 0,
    getMembership(cohortId: string): Observable<CohortMembership> {
      this.getMembershipCalls++;
      return of({
        courseCohortId: cohortId,
        role: this.canWrite ? 'PROFESOR' : 'PROFESOR_LECTURA',
        canRead: true,
        canWrite: this.canWrite,
      });
    },
  };

  async function renderFor(courseId: string): Promise<void> {
    fixture = TestBed.createComponent(CourseDetailPageComponent);
    fixture.componentRef.setInput('courseId', courseId);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    component = fixture.componentInstance;
    compiled = fixture.nativeElement as HTMLElement;
  }

  function buttonLabels(): string[] {
    return Array.from(compiled.querySelectorAll('generic-button')).map(
      button => button.textContent?.trim() ?? '',
    );
  }

  beforeEach(async () => {
    membershipServiceStub.canWrite = true;
    membershipServiceStub.getMembershipCalls = 0;

    await TestBed.configureTestingModule({
      imports: [CourseDetailPageComponent],
      providers: [
        provideRouter([]),
        { provide: CoursesService, useValue: coursesServiceStub },
        { provide: CohortFacade, useValue: cohortFacadeStub },
        { provide: CohortMembershipService, useValue: membershipServiceStub },
        {
          provide: AuthService,
          useValue: {
            currentUser: (): { id: string; role: string } => ({ id: '1', role: 'profesor' }),
          },
        },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    await renderFor('cohort-101');
  });

  it('renders course name, status badge, dates and invitation code', () => {
    expect(compiled.querySelector('.course-title')?.textContent).toContain(
      'Programación Web Frontend',
    );
    expect(compiled.querySelector('.card-item .item-val')?.textContent).toContain('01/03/2026');
    expect(compiled.querySelector('.code-text')?.textContent).toContain('FRONT-2026');
  });

  it('navigates back to /courses when goBack is called', () => {
    let navigatedUrl: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      navigatedUrl = [...commands];
      return Promise.resolve(true);
    };

    component.goBack();
    expect(navigatedUrl).toEqual(['/courses']);
  });

  it('copies the invitation code to clipboard', async () => {
    let copiedText = '';
    Object.assign(navigator, {
      clipboard: {
        writeText: (text: string) => {
          copiedText = text;
          return Promise.resolve();
        },
      },
    });

    await component.copyInvitationCode();
    expect(copiedText).toBe('FRONT-2026');
    expect(component.copySuccess()).toBe(true);
  });

  it('regenerates the invitation code when regenerateCode is clicked', () => {
    component.regenerateCode();
    expect(component.actionSuccess()).toContain('NEW-CODE-999');
  });

  it('opens and closes the edit modal', () => {
    component.openEditModal();
    expect(component.isEditModalOpen()).toBe(true);
    expect(component.availableCourseBases().length).toBe(1);

    component.closeEditModal();
    expect(component.isEditModalOpen()).toBe(false);
  });

  it('deactivates cohort and navigates back to /courses on deleteCohort', () => {
    let navigatedUrl: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      navigatedUrl = [...commands];
      return Promise.resolve(true);
    };

    component.deleteCohort();
    expect(navigatedUrl).toEqual(['/courses']);
  });

  it('shows write actions when the membership grants write access', () => {
    expect(buttonLabels()).toContain('Editar Cohorte');
    expect(buttonLabels()).toContain('Regenerar Código');
    expect(compiled.textContent).not.toContain('Acceso de solo lectura');
  });

  it('hides write actions and explains why in text when the membership is read-only', async () => {
    membershipServiceStub.canWrite = false;
    await renderFor('cohort-101');

    expect(buttonLabels()).not.toContain('Editar Cohorte');
    expect(buttonLabels()).not.toContain('Regenerar Código');
    expect(buttonLabels()).toContain('Copiar Código');
    expect(compiled.textContent).toContain('Acceso de solo lectura');
    expect(compiled.textContent).toContain('no podés editarla');
  });

  it('does not deactivate the cohort when the membership is read-only', async () => {
    membershipServiceStub.canWrite = false;
    await renderFor('cohort-101');
    let navigated = false;
    router.navigate = (): Promise<boolean> => {
      navigated = true;
      return Promise.resolve(true);
    };

    component.deleteCohort();
    expect(navigated).toBe(false);
  });

  it('resolves write access from the membership service, not from the cohort role', async () => {
    membershipServiceStub.canWrite = false;
    await renderFor('cohort-101');

    expect(mockCohortItem.professorRole).toBe('WRITE');
    expect(component.canMutate()).toBe(false);
    expect(membershipServiceStub.getMembershipCalls).toBeGreaterThan(0);
  });
});
