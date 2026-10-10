import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ExternalGroupsService } from '../../../notifications/data-access/services/external-groups.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { CohortGroup } from '../../data-access/cohort-groups.models';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CoursesService } from '../../data-access/courses.service';
import { SectionRestrictionConfiguration } from '../../data-access/course-section.models';
import {
  CourseCohortProfessorPageResponse,
  InviteProfessorRequest,
} from '../../data-access/professor-assignment.models';
import {
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SectionPageResponse,
  SectionResponse,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
import { CohortGeneralPageComponent } from './cohort-general-page.component';

const externalGroupsStub = {
  watch: (): {
    value: () => { telegramUrl: null; discordUrl: null };
    isLoading: () => boolean;
    error: () => undefined;
    reload: () => undefined;
  } => ({
    value: (): { telegramUrl: null; discordUrl: null } => ({
      telegramUrl: null,
      discordUrl: null,
    }),
    isLoading: (): boolean => false,
    error: (): undefined => undefined,
    reload: (): undefined => undefined,
  }),
  save: (): Observable<{ telegramUrl: null; discordUrl: null }> =>
    of({ telegramUrl: null, discordUrl: null }),
  createBindCode: (): Observable<{ code: string }> => of({ code: '' }),
};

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

class CohortGroupsServiceStub {
  readonly groupsValue = signal<CohortGroup[] | undefined>([
    { id: 'group-1', courseCohortId: 'cohort-200', name: 'Comisión 2W2' },
  ]);
  readonly groupsResource = {
    value: this.groupsValue,
    isLoading: () => false,
    error: () => undefined,
  } as unknown as HttpResourceRef<CohortGroup[] | undefined>;

  listGroups = vi.fn(() => this.groupsResource);
}

class ExternalGroupsServiceStub {
  watch() {
    return {
      isLoading: signal(false),
      error: signal<unknown>(null),
      value: signal(undefined),
    };
  }

  save = vi.fn(() => of(undefined));
  createBindCode = vi.fn(() => of({ deepLink: '', expiresAt: '' }));
}

class SectionRestrictionsServiceStub {
  readonly configuration: SectionRestrictionConfiguration = {
    operator: 'ALL',
    onUnmet: 'LOCKED',
    conditions: [],
  };

  getRestrictions = vi.fn(() => of(this.configuration));
}

describe('CohortGeneralPageComponent', () => {
  let fixture: ComponentFixture<CohortGeneralPageComponent>;
  let facade: CohortContextFacade;
  let service: CoursesServiceStub;
  let sectionsService: SectionsServiceStub;
  let groupsService: CohortGroupsServiceStub;
  let restrictionsService: SectionRestrictionsServiceStub;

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
    sectionsService = new SectionsServiceStub();
    groupsService = new CohortGroupsServiceStub();
    restrictionsService = new SectionRestrictionsServiceStub();
    await TestBed.configureTestingModule({
      imports: [CohortGeneralPageComponent],
      providers: [
        CohortContextFacade,
        { provide: CoursesService, useValue: service },
        { provide: SectionsService, useValue: sectionsService },
        { provide: ExternalGroupsService, useValue: externalGroupsStub },
        { provide: CohortGroupsService, useValue: groupsService },
        { provide: SectionRestrictionsService, useValue: restrictionsService },
        { provide: ExternalGroupsService, useClass: ExternalGroupsServiceStub },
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

  it('shows readable access restrictions to professors without entering settings', () => {
    restrictionsService.getRestrictions.mockReturnValueOnce(
      of({
        operator: 'ALL',
        onUnmet: 'LOCKED',
        conditions: [
          { type: 'GROUP', cohortGroupId: 'group-1' },
          { type: 'DATE', from: '2026-10-10', until: '2026-10-20' },
          { type: 'SECTION_COMPLETED', requiredSectionId: sectionsService.section.id },
        ],
      } satisfies SectionRestrictionConfiguration),
    );

    fixture.destroy();
    fixture = TestBed.createComponent(CohortGeneralPageComponent);
    fixture.detectChanges();

    const restrictionText =
      (fixture.nativeElement as HTMLElement).querySelector('.section-restrictions')?.textContent ??
      '';
    expect(restrictionText).toContain('Restricciones de acceso');
    expect(restrictionText).toContain('Comisión 2W2');
    expect(restrictionText).toContain('10/10/2026');
    expect(restrictionText).toContain('20/10/2026');
    expect(restrictionText).toContain('Unidad 1');
  });

  it('keeps the section description visible while its details are collapsed', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const disclosure = compiled.querySelector<HTMLDetailsElement>('.section-disclosure');
    const summary = disclosure?.querySelector('.section-summary');

    expect(disclosure).toBeTruthy();
    expect(disclosure?.open).toBe(false);
    expect(summary?.textContent).toContain('Unidad 1');
    expect(summary?.textContent).toContain('Fundamentos');
    expect(summary?.querySelector('.section-description')).toBeTruthy();
  });

  it('shows section actions in a three-dot menu without expanding its details', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const card = compiled.querySelector('.section-card');
    const disclosure = card?.querySelector<HTMLDetailsElement>('.section-disclosure');
    const menuSlot = card?.querySelector('.section-menu-slot');
    const menuTrigger = menuSlot?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');

    expect(disclosure?.open).toBe(false);
    expect(menuSlot).toBeTruthy();
    expect(disclosure?.contains(menuSlot ?? null)).toBe(false);
    expect(menuTrigger?.textContent).toContain('•••');

    menuTrigger?.click();
    fixture.detectChanges();

    const menuItems = menuSlot?.querySelectorAll('[role="menuitem"]');
    expect(disclosure?.open).toBe(false);
    expect(menuItems?.length).toBe(3);
    expect(menuSlot?.textContent).toContain('Configuración');
    expect(menuSlot?.textContent).toContain('Ocultar');
    expect(menuSlot?.textContent).toContain('Dar de baja');
  });

  it('navigates to the routed settings screen for a section', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const component = fixture.componentInstance;
    const section = component.sections()[0];

    component.openSectionSettings(section);

    expect(navigateSpy).toHaveBeenCalledWith([
      '/courses',
      'cohort-200',
      'general',
      'sections',
      section.id,
      'settings',
    ]);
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
    const button = Array.from(compiled.querySelectorAll<HTMLElement>('generic-button')).find(btn =>
      btn.textContent?.includes('Asignar profesores'),
    )!;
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

    it('explains a missing gestor role rejected by the backend authorization', () => {
      expect(failInvitationWith({ code: 'ACCESS_DENIED' })).toBe(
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

describe('CohortGeneralPageComponent empty sections', () => {
  it('renders the institutional empty state with a create action for writers', async () => {
    const emptyPage: SectionPageResponse = {
      content: [],
      page: 0,
      size: 50,
      totalElements: 0,
      totalPages: 0,
    };
    const emptyResource = {
      value: () => emptyPage,
      isLoading: () => false,
      error: () => undefined,
      reload: vi.fn<() => void>(),
    } as unknown as HttpResourceRef<SectionPageResponse | undefined>;
    const sectionsStub = {
      listCohortSections: vi.fn(() => emptyResource),
      updateSection: vi.fn(() => of(new SectionsServiceStub().section)),
      replaceSectionSettings: vi.fn(() => of(DEFAULT_SECTION_SETTINGS_RESPONSE)),
    };

    await TestBed.configureTestingModule({
      imports: [CohortGeneralPageComponent],
      providers: [
        CohortContextFacade,
        { provide: CoursesService, useValue: new CoursesServiceStub() },
        { provide: SectionsService, useValue: sectionsStub },
        { provide: ExternalGroupsService, useClass: ExternalGroupsServiceStub },
      ],
    }).compileComponents();

    const cohort: CourseCohortDetail = {
      id: 'cohort-200',
      courseBaseId: 'base-1',
      courseBaseName: 'Programación IV',
      status: 'ACTIVE',
      startDate: '2026-03-01',
      endDate: '2026-07-15',
      invitationCode: 'PROG4-2026',
      professorRole: 'PROFESSOR',
    };
    const context = TestBed.inject(CohortContextFacade);
    context.setCohort(cohort);
    context.setMembership({
      courseCohortId: cohort.id,
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });

    const emptyFixture = TestBed.createComponent(CohortGeneralPageComponent);
    emptyFixture.detectChanges();

    const compiled = emptyFixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('generic-empty-state')).toBeTruthy();
    expect(compiled.textContent).toContain('Todavía no hay secciones');

    const createButton = Array.from(
      compiled.querySelectorAll<HTMLElement>('generic-empty-state generic-button'),
    ).find(button => button.textContent?.includes('Nueva sección'))!;
    createButton.click();
    emptyFixture.detectChanges();

    expect(emptyFixture.componentInstance.isCreateSectionOpen()).toBe(true);
    expect(compiled.querySelector('app-section-form-modal')).toBeTruthy();
  });
});
