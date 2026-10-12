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
import { CourseContent, CourseContentDownload } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import { CoursesService } from '../../data-access/courses.service';
import { SectionRestrictionConfiguration } from '../../data-access/course-section.models';
import {
  CourseCohortProfessorPageResponse,
  InviteProfessorRequest,
} from '../../data-access/professor-assignment.models';
import {
  CreateSectionRequest,
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SectionPageResponse,
  SectionResponse,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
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
  readonly sectionItems = signal<SectionResponse[]>([this.section]);
  readonly sectionsResource = {
    value: () =>
      ({
        content: this.sectionItems(),
        page: 0,
        size: 50,
        totalElements: this.sectionItems().length,
        totalPages: 1,
      }) satisfies SectionPageResponse,
    isLoading: () => false,
    error: () => undefined,
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<SectionPageResponse | undefined>;

  listCohortSections = vi.fn(() => this.sectionsResource);
  createSection = vi.fn((_cohortId: string, payload: CreateSectionRequest) =>
    of({
      ...this.section,
      id: 'subsection-created',
      title: payload.title,
      description: payload.description ?? '',
      isVisible: payload.isVisible ?? false,
      parentSectionId: payload.parentSectionId ?? null,
    }),
  );
  updateSection = vi.fn((_id: string, _payload: unknown) => of(this.section));
  deleteSection = vi.fn((_id: string) => of(undefined));
  completeSection = vi.fn((_id: string) => of(this.section));
  uncompleteSection = vi.fn((_id: string) => of(undefined));
  invalidateListingCache = vi.fn<() => void>();
  reorderSections = vi.fn((_cohortId: string, _orderedIds: string[]) => of(undefined));
  getAllActiveSections = vi.fn((_cohortId: string) => of([this.section]));
  replaceSectionSettings = vi.fn((_id: string, _revision: number, _payload: unknown) =>
    of(DEFAULT_SECTION_SETTINGS_RESPONSE),
  );
}

class CourseContentServiceStub {
  readonly content: CourseContent = {
    id: 'pdf-1',
    courseCohortId: 'cohort-200',
    courseSectionId: '11111111-1111-4111-8111-111111111111',
    type: 'FILE',
    title: 'Apunte de Unidad 1.pdf',
    externalUrl: null,
    fileName: 'apunte-unidad-1.pdf',
    contentType: 'application/pdf',
    size: 4096,
    status: 'READY',
    createdDatetime: '2026-10-10T12:00:00Z',
  };
  readonly contentsValue = signal<CourseContent[] | undefined>([this.content]);
  readonly contentsResource = {
    value: this.contentsValue,
    isLoading: () => false,
    error: () => undefined,
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<CourseContent[] | undefined>;

  listSectionContents = vi.fn(
    (_courseCohortId: () => string | undefined, _courseSectionId: () => string | undefined) =>
      this.contentsResource,
  );
  getDownloadUrl = vi.fn<
    (_contentId: string, _inline: boolean) => Observable<CourseContentDownload>
  >(() =>
    of({
      url: 'https://storage.test/signed-pdf',
      expiresAt: '2026-10-10T12:30:00Z',
    }),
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
  watch(): {
    isLoading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<unknown>>;
    value: ReturnType<typeof signal<undefined>>;
  } {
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

  getRestrictions = vi.fn((_sectionId: string) => of(this.configuration));
}

describe('CohortGeneralPageComponent', () => {
  let fixture: ComponentFixture<CohortGeneralPageComponent>;
  let facade: CohortContextFacade;
  let service: CoursesServiceStub;
  let sectionsService: SectionsServiceStub;
  let contentService: CourseContentServiceStub;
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
    contentService = new CourseContentServiceStub();
    groupsService = new CohortGroupsServiceStub();
    restrictionsService = new SectionRestrictionsServiceStub();
    await TestBed.configureTestingModule({
      imports: [CohortGeneralPageComponent],
      providers: [
        CohortContextFacade,
        { provide: CoursesService, useValue: service },
        { provide: SectionsService, useValue: sectionsService },
        { provide: CourseContentService, useValue: contentService },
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

  it('renders general workspace header', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Contenido del curso');
  });

  it('opens the marketplace management page for staff', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.openMarketplace();

    expect(navigateSpy).toHaveBeenCalledWith(['/marketplace/manage', 'cohort-200']);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Gestionar vitrina');
  });

  it('hides the marketplace management of an archived cohort', () => {
    facade.setCohort({ ...mockCohort, status: 'ARCHIVED' });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Gestionar vitrina');
  });

  describe('archived cohort write guards (US-06, CA6)', () => {
    beforeEach(() => {
      facade.setCohort({ ...mockCohort, professorRole: 'GESTOR', status: 'ARCHIVED' });
      fixture.detectChanges();
    });

    it('hides the professor assignment action even for a gestor', () => {
      expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
        'Asignar profesores',
      );
    });

    it('ignores the professor assignment handlers', () => {
      const component = fixture.componentInstance;

      component.openAssignModal();
      component.assignProfessor({
        professorId: 'prof-001',
        rol: 'PROFESSOR',
      } satisfies InviteProfessorRequest);

      expect(component.isAssignModalOpen()).toBe(false);
      expect(service.getProfessors).not.toHaveBeenCalled();
      expect(service.inviteProfessor).not.toHaveBeenCalled();
    });

    it('ignores the section creation handlers', () => {
      const component = fixture.componentInstance;

      component.openCreateSection();
      component.openCreateSubsection(sectionsService.section);
      component.createSection({ title: 'Nueva', description: '', isVisible: true });

      expect(component.isCreateSectionOpen()).toBe(false);
      expect(sectionsService.createSection).not.toHaveBeenCalled();
    });

    it('ignores the visibility toggle', () => {
      fixture.componentInstance.toggleSectionVisibility(sectionsService.section);

      expect(sectionsService.updateSection).not.toHaveBeenCalled();
    });

    it('ignores the section deletion handlers', () => {
      const component = fixture.componentInstance;

      component.requestSectionDelete(sectionsService.section);
      component.deleteSectionTarget.set(sectionsService.section);
      component.confirmSectionDelete();

      expect(sectionsService.deleteSection).not.toHaveBeenCalled();
    });

    it('ignores the reorder handlers', () => {
      const component = fixture.componentInstance;

      component.enterReorder();
      component.onReorder({
        orderedIds: [sectionsService.section.id],
        movedId: sectionsService.section.id,
        message: 'Orden actualizado.',
      });

      expect(component.isReorderMode()).toBe(false);
      expect(sectionsService.getAllActiveSections).not.toHaveBeenCalled();
      expect(sectionsService.reorderSections).not.toHaveBeenCalled();
    });

    it('does not navigate to the marketplace management', () => {
      const router = TestBed.inject(Router);
      const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      fixture.componentInstance.openMarketplace();

      expect(navigateSpy).not.toHaveBeenCalled();
    });
  });

  it('renders the integrated section workspace with backend section data', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const hostEl = compiled.querySelector('.sections-workspace');
    expect(hostEl).toBeTruthy();
    expect(compiled.querySelector('.section-card')).toBeTruthy();
    expect(compiled.textContent).toContain('Unidad 1');
  });

  it('persists a student completion and reloads the complete sections tree', () => {
    facade.setMembership({
      courseCohortId: mockCohort.id,
      role: 'STUDENT',
      canRead: true,
      canWrite: false,
    });
    fixture.detectChanges();

    fixture.componentInstance.toggleSectionCompletion({
      ...sectionsService.section,
      accessState: 'AVAILABLE',
      isCompleted: false,
    });

    expect(sectionsService.completeSection).toHaveBeenCalledWith(sectionsService.section.id);
    expect(sectionsService.invalidateListingCache).toHaveBeenCalled();
    expect(sectionsService.sectionsResource.reload).toHaveBeenCalled();
  });

  it('does not persist completion for a locked section', () => {
    facade.setMembership({
      courseCohortId: mockCohort.id,
      role: 'STUDENT',
      canRead: true,
      canWrite: false,
    });

    fixture.componentInstance.toggleSectionCompletion({
      ...sectionsService.section,
      accessState: 'LOCKED',
    });

    expect(sectionsService.completeSection).not.toHaveBeenCalled();
    expect(sectionsService.uncompleteSection).not.toHaveBeenCalled();
  });

  it('does not request editorial restrictions for a student', () => {
    restrictionsService.getRestrictions.mockClear();
    facade.setMembership({
      courseCohortId: mockCohort.id,
      role: 'STUDENT',
      canRead: true,
      canWrite: false,
    });
    fixture.detectChanges();

    expect(restrictionsService.getRestrictions).not.toHaveBeenCalled();
  });

  it('shows the PDFs assigned to a section and requests an inline URL when opened', () => {
    const replace = vi.fn();
    const popup = {
      opener: window,
      document: { title: '' },
      location: { replace },
      close: vi.fn(),
    } as unknown as Window;
    vi.spyOn(window, 'open').mockReturnValue(popup);

    const disclosure = (fixture.nativeElement as HTMLElement).querySelector<HTMLDetailsElement>(
      '.section-disclosure',
    );
    if (disclosure) disclosure.open = true;
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Apunte de Unidad 1.pdf');
    const [cohortIdSignal, sectionIdSignal] = contentService.listSectionContents.mock.calls[0];
    expect(cohortIdSignal()).toBe('cohort-200');
    expect(sectionIdSignal()).toBe(sectionsService.section.id);

    host.querySelector<HTMLButtonElement>('app-section-resource-list button')?.click();

    expect(contentService.getDownloadUrl).toHaveBeenCalledWith('pdf-1', true);
    expect(replace).toHaveBeenCalledWith('https://storage.test/signed-pdf');
    expect(popup.opener).toBeNull();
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

  it('loads and renders restrictions configured on subsections', () => {
    const subsection: SectionResponse = {
      ...sectionsService.section,
      id: 'subsection-1',
      title: 'Material teórico',
      parentSectionId: sectionsService.section.id,
      orderIndex: 1,
    };
    sectionsService.sectionItems.set([sectionsService.section, subsection]);
    restrictionsService.getRestrictions.mockImplementation(sectionId => {
      const configuration: SectionRestrictionConfiguration =
        sectionId === subsection.id
          ? {
              operator: 'ALL',
              onUnmet: 'LOCKED',
              conditions: [{ type: 'DATE', from: '2026-10-10', until: '2026-10-20' }],
            }
          : { operator: 'ALL', onUnmet: 'LOCKED', conditions: [] };
      return of(configuration);
    });

    fixture.destroy();
    fixture = TestBed.createComponent(CohortGeneralPageComponent);
    fixture.detectChanges();

    expect(restrictionsService.getRestrictions).toHaveBeenCalledWith(subsection.id);
    const subsectionCard = (fixture.nativeElement as HTMLElement).querySelector('.subsection-card');
    expect(subsectionCard?.querySelector('.section-restrictions')?.textContent).toContain(
      '10/10/2026',
    );
  });

  it('keeps the section description visible while its details are collapsed', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const disclosure = compiled.querySelector<HTMLDetailsElement>('.section-disclosure');

    expect(disclosure).toBeTruthy();
    expect(disclosure?.open).toBe(false);
    expect(disclosure?.textContent).toContain('Unidad 1');
    expect(disclosure?.textContent).toContain('Fundamentos');
  });

  it('renders rich section descriptions without exposing HTML tags', () => {
    sectionsService.sectionItems.set([
      { ...sectionsService.section, description: '<p>Descripción enriquecida</p>' },
    ]);
    fixture.detectChanges();

    const description = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '.section-description',
    );
    expect(description?.innerHTML).toContain('<p>Descripción enriquecida</p>');
    expect(description?.textContent).toBe('Descripción enriquecida');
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
    expect(menuItems?.length).toBe(4);
    expect(menuSlot?.textContent).toContain('Configuración');
    expect(menuSlot?.textContent).toContain('Ver');
    expect(menuSlot?.textContent).not.toContain('Subir recursos');
    expect(menuSlot?.textContent).not.toContain('Añadir subsección');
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

  it('groups a subsection under its parent and never offers a third nesting level', () => {
    const subsection: SectionResponse = {
      ...sectionsService.section,
      id: 'subsection-1',
      parentSectionId: sectionsService.section.id,
      title: 'Material teórico',
      orderIndex: 0,
    };
    sectionsService.sectionItems.set([subsection, sectionsService.section]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.sections()).toEqual([sectionsService.section]);
    expect(fixture.componentInstance.subsectionsFor(sectionsService.section.id)).toEqual([
      subsection,
    ]);
    expect(host.querySelector('.subsection-card')?.textContent).toContain('Material teórico');
  });

  it('navigates to the read-only section view', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.openSectionView(sectionsService.section);

    expect(navigateSpy).toHaveBeenCalledWith([
      '/courses',
      'cohort-200',
      'sections',
      sectionsService.section.id,
    ]);
  });

  it('creates a subsection with the selected root section as parent', () => {
    const component = fixture.componentInstance;
    component.openCreateSubsection(sectionsService.section);
    component.createSection({
      title: 'Ejercicios',
      description: 'Práctica guiada',
      isVisible: false,
    });

    expect(sectionsService.createSection).toHaveBeenCalledWith('cohort-200', {
      title: 'Ejercicios',
      description: 'Práctica guiada',
      isVisible: false,
      parentSectionId: sectionsService.section.id,
    });
    expect(component.subsectionParent()).toBeNull();
    expect(component.sectionSuccess()).toContain('subsección');
  });

  it('opens the resources tab for a subsection', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const subsection: SectionResponse = {
      ...sectionsService.section,
      id: 'subsection-1',
      parentSectionId: sectionsService.section.id,
    };

    fixture.componentInstance.openSectionResources(subsection);

    expect(navigateSpy).toHaveBeenCalledWith(
      ['/courses', 'cohort-200', 'general', 'sections', 'subsection-1', 'settings'],
      { queryParams: { tab: 'resources' } },
    );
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
