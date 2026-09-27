import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CoursesService } from '../../data-access/courses.service';
import {
  CourseCohortProfessorPageResponse,
  InviteProfessorRequest,
} from '../../data-access/professor-assignment.models';
import { CohortGeneralPageComponent } from './cohort-general-page.component';

class CoursesServiceStub {
  rosterResource: HttpResourceRef<CourseCohortProfessorPageResponse | undefined> = {
    value: () => undefined,
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<CourseCohortProfessorPageResponse | undefined>;

  listCourseCohortProfessors = vi.fn<
    (
      courseCohortIdSignal: () => string | undefined,
    ) => HttpResourceRef<CourseCohortProfessorPageResponse | undefined>
  >(() => this.rosterResource);

  inviteProfessor = vi.fn<
    (courseCohortId: string, payload: InviteProfessorRequest) => Observable<unknown>
  >(() => of({}));

  getProfessors = vi.fn<
    () => Observable<{ id: string; name: string; email?: string; role?: string }[]>
  >(() => of([{ id: 'prof-001', name: 'María González', role: 'teacher' }]));
}

describe('CohortGeneralPageComponent', () => {
  let fixture: ComponentFixture<CohortGeneralPageComponent>;
  let facade: CohortContextFacade;
  let service: CoursesServiceStub;

  const mockCohort: CourseCohortDetail = {
    id: 'cohort-200',
    courseBaseId: 'base-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    invitationCode: 'PROG4-2026',
    professorRole: 'PROFESSOR',
  };

  beforeEach(async () => {
    service = new CoursesServiceStub();
    await TestBed.configureTestingModule({
      imports: [CohortGeneralPageComponent],
      providers: [CohortContextFacade, { provide: CoursesService, useValue: service }],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    facade.setCohort(mockCohort);

    fixture = TestBed.createComponent(CohortGeneralPageComponent);
    fixture.detectChanges();
  });

  it('renders course name and general header', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Programación IV');
    expect(compiled.textContent).toContain('Contenidos y Actividades');
  });

  it('renders Moodle-style sections host container and empty state slot', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const hostEl = compiled.querySelector('.moodle-sections-host');
    expect(hostEl).toBeTruthy();
    expect(compiled.querySelector('generic-empty-state')).toBeTruthy();
    expect(compiled.textContent).toContain('Estructura del Curso (Secciones y Actividades)');
  });

  it('hides the professor assignment action for non-gestor professors', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('Asignar profesores');
  });

  it('shows the professor assignment action for gestor users', () => {
    facade.setCohort({ ...mockCohort, professorRole: 'GESTOR' });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Asignar profesores');
  });

  it('opens and closes the assignment modal for gestor users', () => {
    facade.setCohort({ ...mockCohort, professorRole: 'GESTOR' });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const button = compiled.querySelector<HTMLElement>('generic-button')!;
    button.click();
    fixture.detectChanges();

    expect(compiled.querySelector('app-professor-assignment-modal')).toBeTruthy();

    const component = fixture.componentInstance;
    component.closeAssignModal();
    fixture.detectChanges();

    expect(compiled.querySelector('app-professor-assignment-modal')).toBeFalsy();
  });

  it('assigns a professor and reflects the result after a successful invitation', () => {
    facade.setCohort({ ...mockCohort, professorRole: 'GESTOR' });
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.assignProfessor({
      professorId: 'prof-001',
      rol: 'PROFESSOR',
    } satisfies InviteProfessorRequest);
    fixture.detectChanges();

    expect(service.inviteProfessor).toHaveBeenCalledWith('cohort-200', {
      professorId: 'prof-001',
      rol: 'PROFESSOR',
    });
    expect(component.isAssignModalOpen()).toBe(false);
    expect(service.rosterResource.reload).toHaveBeenCalled();
  });

  it('surfaces a conflict error when the professor is already assigned', () => {
    facade.setCohort({ ...mockCohort, professorRole: 'GESTOR' });
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.openAssignModal();

    service.inviteProfessor.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { status: 409, code: 'CONFLICT', message: 'User already assigned' },
          }),
      ),
    );

    component.assignProfessor({
      professorId: 'prof-001',
      rol: 'PROFESSOR',
    } satisfies InviteProfessorRequest);
    fixture.detectChanges();

    expect(component.assignmentError()).toBe(
      'El usuario ya está asignado como profesor de esta cohorte.',
    );
    expect(component.isAssignModalOpen()).toBe(true);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('generic-callout')).toBeTruthy();
  });
});
