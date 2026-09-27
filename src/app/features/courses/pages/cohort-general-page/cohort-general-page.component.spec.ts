import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import {
  CourseSectionPageResponse,
  EMPTY_SECTION_RESTRICTIONS,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';
import { CoursesService } from '../../data-access/courses.service';
import {
  CourseCohortProfessorPageResponse,
  InviteProfessorRequest,
} from '../../data-access/professor-assignment.models';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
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
}

class SectionRestrictionsServiceStub {
  sectionsResource = {
    value: () =>
      ({
        content: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            courseCohortId: 'cohort-200',
            title: 'Unidad 1',
            description: 'Fundamentos',
            orderIndex: 0,
            isVisible: true,
            isActive: true,
            activeActivityCount: 2,
          },
        ],
        page: 0,
        size: 50,
        totalElements: 1,
        totalPages: 1,
      }) satisfies CourseSectionPageResponse,
    isLoading: () => false,
    error: () => undefined,
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<CourseSectionPageResponse | undefined>;

  restrictionsResource = {
    value: () => EMPTY_SECTION_RESTRICTIONS,
    isLoading: () => false,
    error: () => undefined,
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<SectionRestrictionConfiguration | undefined>;

  listSections = vi.fn(() => this.sectionsResource);
  restrictions = vi.fn(() => this.restrictionsResource);
  replaceRestrictions = vi.fn((_sectionId: string, value: SectionRestrictionConfiguration) =>
    of(value),
  );
}

describe('CohortGeneralPageComponent', () => {
  let fixture: ComponentFixture<CohortGeneralPageComponent>;
  let facade: CohortContextFacade;
  let service: CoursesServiceStub;
  let restrictionService: SectionRestrictionsServiceStub;

  const mockCohort: CourseCohortDetail = {
    id: 'cohort-200',
    courseBaseId: 'base-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    invitationCode: 'PROG4-2026',
    professorRole: 'PROFESOR',
  };

  beforeEach(async () => {
    service = new CoursesServiceStub();
    restrictionService = new SectionRestrictionsServiceStub();
    await TestBed.configureTestingModule({
      imports: [CohortGeneralPageComponent],
      providers: [
        CohortContextFacade,
        { provide: CoursesService, useValue: service },
        { provide: SectionRestrictionsService, useValue: restrictionService },
      ],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    facade.setCohort(mockCohort);

    fixture = TestBed.createComponent(CohortGeneralPageComponent);
    fixture.detectChanges();
  });

  it('renders course name and general header', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Programación IV');
    expect(compiled.textContent).toContain('Contenido del curso');
  });

  it('renders the temporary section workspace with backend section data', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const hostEl = compiled.querySelector('.sections-workspace');
    expect(hostEl).toBeTruthy();
    expect(compiled.querySelector('.section-card')).toBeTruthy();
    expect(compiled.textContent).toContain('Unidad 1');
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
      rol: 'PROFESOR',
    } satisfies InviteProfessorRequest);
    fixture.detectChanges();

    expect(service.inviteProfessor).toHaveBeenCalledWith('cohort-200', {
      professorId: 'prof-001',
      rol: 'PROFESOR',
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
      rol: 'PROFESOR',
    } satisfies InviteProfessorRequest);
    fixture.detectChanges();

    expect(component.assignmentError()).toBe(
      'El usuario ya está asignado como profesor de esta cohorte.',
    );
    expect(component.isAssignModalOpen()).toBe(true);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('generic-callout')).toBeTruthy();
  });

  it('opens and persists restrictions for a real backend section', () => {
    const component = fixture.componentInstance;
    const section = component.sections()[0];
    const configuration: SectionRestrictionConfiguration = {
      operator: 'ALL',
      onUnmet: 'LOCKED',
      conditions: [{ type: 'DATE', from: '2026-10-01T09:00:00-03:00' }],
    };

    component.openRestrictionEditor(section);
    fixture.detectChanges();
    component.saveRestrictions(configuration);

    expect(restrictionService.replaceRestrictions).toHaveBeenCalledWith(section.id, configuration);
    expect(component.selectedRestrictionSection()).toBeNull();
    expect(component.sectionSuccess()).toContain('se guardaron en el backend');
  });
});
