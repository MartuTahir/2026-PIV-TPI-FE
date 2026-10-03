import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import {
  EMPTY_SECTION_RESTRICTIONS,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';
import { CoursesService } from '../../data-access/courses.service';
import {
  CourseCohortProfessorPageResponse,
  InviteProfessorRequest,
} from '../../data-access/professor-assignment.models';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
import {
  DEFAULT_SECTION_SETTINGS,
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SectionPageResponse,
  SectionResponse,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { CohortGeneralPageComponent } from './cohort-general-page.component';

class CoursesServiceStub {
  readonly rosterValue = signal<CourseCohortProfessorPageResponse | undefined>(undefined);
  readonly rosterLoading = signal(false);
  readonly rosterError = signal<unknown>(undefined);
  rosterIdSignal: () => string | undefined = () => undefined;

  rosterResource: HttpResourceRef<CourseCohortProfessorPageResponse | undefined> = {
    value: this.rosterValue,
    isLoading: this.rosterLoading,
    error: this.rosterError,
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<CourseCohortProfessorPageResponse | undefined>;

  listCourseCohortProfessors = vi.fn<
    (
      courseCohortIdSignal: () => string | undefined,
    ) => HttpResourceRef<CourseCohortProfessorPageResponse | undefined>
  >(idSignal => {
    this.rosterIdSignal = idSignal;
    return this.rosterResource;
  });

  inviteProfessor = vi.fn<
    (courseCohortId: string, payload: InviteProfessorRequest) => Observable<unknown>
  >(() => of({}));

  getProfessors = vi.fn<
    () => Observable<{ id: string; name: string; email?: string; role?: string }[]>
  >(() => of([{ id: 'prof-001', name: 'María González', role: 'teacher' }]));
}

class SectionRestrictionsServiceStub {
  restrictionsResource = {
    value: () => EMPTY_SECTION_RESTRICTIONS,
    isLoading: () => false,
    error: () => undefined,
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<SectionRestrictionConfiguration | undefined>;

  restrictions = vi.fn(() => this.restrictionsResource);
  replaceRestrictions = vi.fn((_sectionId: string, value: SectionRestrictionConfiguration) =>
    of(value),
  );
}

class SectionsServiceStub {
  readonly section: SectionResponse = {
    id: '11111111-1111-4111-8111-111111111111',
    courseCohortId: 'cohort-200',
    title: 'Unidad 1',
    description: 'Fundamentos',
    orderIndex: 0,
    isVisible: true,
    isActive: true,
    activeActivityCount: 2,
    settings: DEFAULT_SECTION_SETTINGS_RESPONSE,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
  readonly sectionsResource = {
    value: () =>
      ({
        content: [this.section],
        page: 0,
        size: 50,
        totalElements: 1,
        totalPages: 1,
      }) satisfies SectionPageResponse,
    isLoading: () => false,
    error: () => undefined,
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<SectionPageResponse | undefined>;

  listCohortSections = vi.fn(() => this.sectionsResource);
  updateSection = vi.fn((_id: string, _payload: unknown) => of(this.section));
  replaceSectionSettings = vi.fn((_id: string, _revision: number, _payload: unknown) =>
    of(DEFAULT_SECTION_SETTINGS_RESPONSE),
  );
}

describe('CohortGeneralPageComponent', () => {
  let fixture: ComponentFixture<CohortGeneralPageComponent>;
  let facade: CohortContextFacade;
  let service: CoursesServiceStub;
  let restrictionService: SectionRestrictionsServiceStub;
  let sectionsService: SectionsServiceStub;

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
    restrictionService = new SectionRestrictionsServiceStub();
    sectionsService = new SectionsServiceStub();
    await TestBed.configureTestingModule({
      imports: [CohortGeneralPageComponent],
      providers: [
        CohortContextFacade,
        { provide: CoursesService, useValue: service },
        { provide: SectionRestrictionsService, useValue: restrictionService },
        { provide: SectionsService, useValue: sectionsService },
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

  it('opens the marketplace management page for staff', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.openMarketplace();

    expect(navigateSpy).toHaveBeenCalledWith(['/marketplace/manage', 'cohort-200']);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Gestionar vitrina');
  });

  it('renders the integrated section workspace with backend section data', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const hostEl = compiled.querySelector('.sections-workspace');
    expect(hostEl).toBeTruthy();
    expect(compiled.querySelector('.section-card')).toBeTruthy();
    expect(compiled.textContent).toContain('Unidad 1');
  });

  it('updates core fields before replacing settings with the latest revision', () => {
    const component = fixture.componentInstance;
    const section = component.sections()[0];
    component.openSectionEditor(section);

    component.saveSectionSettings({
      title: 'Unidad actualizada',
      description: 'Nuevo resumen',
      isVisible: false,
      settings: DEFAULT_SECTION_SETTINGS,
    });

    expect(sectionsService.updateSection).toHaveBeenCalled();
    expect(sectionsService.replaceSectionSettings).toHaveBeenCalledWith(
      section.id,
      section.settings.revision,
      DEFAULT_SECTION_SETTINGS,
    );
    expect(component.selectedSettingsSection()).toBeNull();
    expect(component.sectionSuccess()).toContain('se guardó en el backend');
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

  describe('invitation error messages', () => {
    function failInvitationWith(error: unknown): string {
      facade.setCohort({ ...mockCohort, professorRole: 'GESTOR' });
      fixture.detectChanges();
      service.inviteProfessor.mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 400, error })),
      );
      fixture.componentInstance.assignProfessor({ professorId: 'prof-001', rol: 'PROFESSOR' });
      return fixture.componentInstance.assignmentError();
    }

    it('explains a missing gestor permission', () => {
      expect(failInvitationWith({ code: 'FORBIDDEN' })).toBe(
        'No tenés permisos de gestor para realizar esta asignación.',
      );
    });

    it('explains a missing or inactive cohort', () => {
      expect(failInvitationWith({ code: 'NOT_FOUND' })).toBe(
        'La cohorte no existe o no está activa.',
      );
    });

    it('shows the backend message for other errors', () => {
      expect(failInvitationWith({ code: 'BAD_REQUEST', message: 'rol is required' })).toBe(
        'rol is required',
      );
    });

    it('suggests checking the backend when the error has no body', () => {
      expect(failInvitationWith(null)).toBe('Revisá que el backend esté activo.');
    });
  });

  describe('teaching staff list', () => {
    function rosterWith(
      ...members: [professorId: string, rol: 'PROFESSOR' | 'PROFESSOR_READ_ONLY'][]
    ): CourseCohortProfessorPageResponse {
      return {
        content: members.map(([professorId, rol]) => ({
          id: `assignment-${professorId}`,
          courseCohortId: mockCohort.id,
          professorId,
          rol,
          activo: true,
          createdAt: '2026-03-10T12:00:00Z',
        })),
        page: 0,
        size: 20,
        totalElements: members.length,
        totalPages: 1,
      } satisfies CourseCohortProfessorPageResponse;
    }

    function staffText(): string {
      const compiled = fixture.nativeElement as HTMLElement;
      return compiled.querySelector('app-cohort-staff-list')?.textContent ?? '';
    }

    it('does not request nor show the staff list to non-gestor professors', () => {
      const compiled = fixture.nativeElement as HTMLElement;

      expect(service.rosterIdSignal()).toBeUndefined();
      expect(compiled.querySelector('app-cohort-staff-list')).toBeNull();
    });

    it('shows the cohort staff with their permission to gestors', () => {
      service.rosterValue.set(rosterWith(['2db91e4f-a408-4b4f-85ec-a68804984cad', 'PROFESSOR']));
      facade.setCohort({ ...mockCohort, professorRole: 'GESTOR' });
      fixture.detectChanges();

      expect(service.rosterIdSignal()).toBe('cohort-200');
      expect(staffText()).toContain('Equipo docente');
      expect(fixture.componentInstance.roster().data[0].rol).toBe('PROFESSOR');
    });

    it('reflects the invited user in the staff list once the roster reloads', () => {
      facade.setCohort({ ...mockCohort, professorRole: 'GESTOR' });
      fixture.detectChanges();
      const invitedId = '60796241-af6a-89aa-8fe7-db6567145100';

      fixture.componentInstance.assignProfessor({
        professorId: invitedId,
        rol: 'PROFESSOR_READ_ONLY',
      });
      service.rosterValue.set(rosterWith([invitedId, 'PROFESSOR_READ_ONLY']));
      fixture.detectChanges();

      expect(service.rosterResource.reload).toHaveBeenCalled();
      expect(fixture.componentInstance.roster().data.map(m => m.professorId)).toContain(invitedId);
      expect(staffText()).toContain('(1)');
    });

    it('explains the error when the staff list cannot be loaded', () => {
      service.rosterError.set(new Error('503'));
      facade.setCohort({ ...mockCohort, professorRole: 'GESTOR' });
      fixture.detectChanges();

      expect(staffText()).toContain('No se pudo cargar el equipo docente');
    });
  });
});
