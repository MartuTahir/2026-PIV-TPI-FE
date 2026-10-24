import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';

import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { GenericSelect } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroup } from '../../data-access/cohort-groups.models';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { CourseContent, CourseContentDraft } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import {
  CourseSectionPageResponse,
  EMPTY_SECTION_RESTRICTIONS,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
import {
  DEFAULT_SECTION_SETTINGS,
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SectionResponse,
  SectionSettingsRequest,
  SectionSettingsResponse,
  UpdateSectionRequest,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { SectionRestrictionEditorComponent } from '../../ui/section-restriction-editor/section-restriction-editor.component';
import { SectionSettingsPageComponent } from './section-settings-page.component';

const SECTION: SectionResponse = {
  id: 'section-1',
  courseCohortId: 'cohort-1',
  title: 'Unidad 1',
  description: 'Resumen',
  orderIndex: 0,
  isVisible: true,
  isActive: true,
  activeActivityCount: 2,
  settings: { ...DEFAULT_SECTION_SETTINGS_RESPONSE, revision: 3 },
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

class FacadeStub {
  readonly cohort = signal({
    id: 'cohort-1',
    courseBaseId: 'base-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE' as const,
    startDate: '2026-03-01',
    endDate: '2026-07-01',
    invitationCode: 'PIV-2026',
    professorRole: 'PROFESSOR' as const,
  });
  readonly canWrite = signal(true);
}

class SectionsServiceStub {
  readonly value = signal<SectionResponse | undefined>(SECTION);
  readonly reload = vi.fn<() => void>();
  readonly resource = {
    value: this.value,
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    reload: this.reload,
  } as unknown as HttpResourceRef<SectionResponse | undefined>;
  readonly updateSection = vi.fn<
    (id: string, payload: UpdateSectionRequest) => Observable<SectionResponse>
  >((_id, payload) =>
    of({
      ...SECTION,
      ...payload,
      settings: { ...SECTION.settings, revision: 4 },
    }),
  );
  readonly replaceSectionSettings = vi.fn<
    (
      id: string,
      revision: number,
      payload: SectionSettingsRequest,
    ) => Observable<SectionSettingsResponse>
  >(() => of({ ...DEFAULT_SECTION_SETTINGS_RESPONSE, revision: 5 }));

  getSectionById(): HttpResourceRef<SectionResponse | undefined> {
    return this.resource;
  }
}

class SectionRestrictionsServiceStub {
  readonly reload = vi.fn<() => void>();
  readonly resource = {
    value: signal<SectionRestrictionConfiguration | undefined>(EMPTY_SECTION_RESTRICTIONS),
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    reload: this.reload,
  } as unknown as HttpResourceRef<SectionRestrictionConfiguration | undefined>;
  readonly restrictions = vi.fn(() => this.resource);
  readonly sectionListResource = {
    value: signal<CourseSectionPageResponse | undefined>({
      content: [
        {
          id: SECTION.id,
          courseCohortId: SECTION.courseCohortId,
          title: SECTION.title,
          orderIndex: SECTION.orderIndex,
          isVisible: true,
          isActive: true,
          activeActivityCount: 2,
        },
        {
          id: '7aa28d82-c436-48e1-8181-c530ec214f89',
          courseCohortId: SECTION.courseCohortId,
          title: 'Unidad previa',
          parentSectionId: SECTION.id,
          orderIndex: 1,
          isVisible: true,
          isActive: true,
          activeActivityCount: 1,
        },
        {
          id: '9aa28d82-c436-48e1-8181-c530ec214f89',
          courseCohortId: SECTION.courseCohortId,
          title: 'Subsección siguiente',
          parentSectionId: SECTION.id,
          orderIndex: 2,
          isVisible: true,
          isActive: true,
          activeActivityCount: 1,
        },
        {
          id: '8aa28d82-c436-48e1-8181-c530ec214f89',
          courseCohortId: SECTION.courseCohortId,
          title: 'Otra unidad raíz',
          orderIndex: 2,
          isVisible: true,
          isActive: true,
          activeActivityCount: 1,
        },
      ],
      page: 0,
      size: 50,
      totalElements: 2,
      totalPages: 1,
    }),
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<CourseSectionPageResponse | undefined>;
  readonly listSections = vi.fn(() => this.sectionListResource);
  readonly replaceRestrictions = vi.fn(
    (_id: string, configuration: SectionRestrictionConfiguration) => of(configuration),
  );
}

class CohortGroupsServiceStub {
  readonly groupListResource = {
    value: signal<CohortGroup[] | undefined>([
      {
        id: '11111111-1111-4111-8111-111111111111',
        courseCohortId: SECTION.courseCohortId,
        name: 'Comisión 2W2',
      },
    ]),
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<CohortGroup[] | undefined>;
  readonly listGroups = vi.fn(() => this.groupListResource);
}

class CourseContentServiceStub {
  readonly error = signal<unknown>(undefined);
  readonly value = vi.fn<() => undefined>(() => undefined);
  readonly resource = {
    value: this.value,
    isLoading: signal(false),
    error: this.error,
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<undefined>;

  readonly deleteContent = vi.fn<(_contentId: string) => Observable<void>>(() => of(undefined));
  readonly publish = vi.fn<
    (
      _courseCohortId: string,
      _draft: CourseContentDraft,
      _courseSectionId?: string,
    ) => Observable<CourseContent>
  >(() => of({} as CourseContent));

  listSectionContents(): HttpResourceRef<undefined> {
    return this.resource;
  }
}

describe('SectionSettingsPageComponent', () => {
  let fixture: ComponentFixture<SectionSettingsPageComponent>;
  let service: SectionsServiceStub;
  let restrictionService: SectionRestrictionsServiceStub;
  let groupsService: CohortGroupsServiceStub;
  let contentService: CourseContentServiceStub;

  beforeEach(async () => {
    service = new SectionsServiceStub();
    restrictionService = new SectionRestrictionsServiceStub();
    groupsService = new CohortGroupsServiceStub();
    contentService = new CourseContentServiceStub();
    await TestBed.configureTestingModule({
      imports: [SectionSettingsPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CohortContextFacade, useValue: new FacadeStub() },
        { provide: SectionsService, useValue: service },
        { provide: SectionRestrictionsService, useValue: restrictionService },
        { provide: CohortGroupsService, useValue: groupsService },
        { provide: CourseContentService, useValue: contentService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SectionSettingsPageComponent);
    fixture.componentRef.setInput('sectionId', SECTION.id);
    fixture.detectChanges();
  });

  it('renders a routed page with course context and no modal', () => {
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain('Programación IV');
    expect(compiled.textContent).toContain('Configuración de la sección');
    expect(compiled.textContent).toContain('Unidad 1');
    expect(compiled.querySelector('generic-modal')).toBeNull();
    expect(compiled.querySelector('.page-header')?.textContent).not.toContain('Restricciones');
    expect(compiled.querySelector('.restrictions-footer')?.textContent).toContain(
      'Añadir restricción',
    );
  });

  describe('deleting a section resource', () => {
    function confirmButton(label: string): HTMLElement | undefined {
      return Array.from(
        document.querySelectorAll<HTMLElement>('generic-confirm-modal button'),
      ).find(button => button.textContent?.includes(label));
    }

    it('asks first and deletes only after the professor confirms', () => {
      fixture.componentInstance.askDeleteContent('content-1');
      fixture.detectChanges();

      expect(document.body.textContent).toContain('Eliminar recurso');
      expect(contentService.deleteContent).not.toHaveBeenCalled();

      confirmButton('Eliminar')?.click();
      fixture.detectChanges();

      expect(contentService.deleteContent).toHaveBeenCalledWith('content-1');
      expect(document.body.textContent).not.toContain('Eliminar recurso');
    });

    it('keeps the resource when the professor cancels', () => {
      fixture.componentInstance.askDeleteContent('content-1');
      fixture.detectChanges();
      confirmButton('Cancelar')?.click();
      fixture.detectChanges();

      expect(contentService.deleteContent).not.toHaveBeenCalled();
      expect(document.body.textContent).not.toContain('Eliminar recurso');
    });
  });

  it('explains the access restrictions next to their heading, not inside it', () => {
    const footer = (fixture.nativeElement as HTMLElement).querySelector('.restrictions-footer');
    const trigger = footer?.querySelector('.title-row app-help-hint button[aria-haspopup]');

    expect(trigger?.getAttribute('aria-label')).toBe('Ayuda: Restricciones de acceso');
    expect(footer?.querySelector('h2 app-help-hint')).toBeNull();
  });

  it('synchronizes the resources state from the route tab without an effect', () => {
    fixture.componentRef.setInput('tab', 'resources');
    fixture.detectChanges();

    expect(fixture.componentInstance.isResourcesTabActive()).toBe(true);

    fixture.componentInstance.setResourcesTabActive('settings');

    expect(fixture.componentInstance.isResourcesTabActive()).toBe(false);
  });

  it('uses the current revision and returns to General when settings are saved', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.save({
      title: SECTION.title,
      description: SECTION.description,
      isVisible: SECTION.isVisible,
      settings: DEFAULT_SECTION_SETTINGS,
    });

    expect(service.updateSection).not.toHaveBeenCalled();
    expect(service.replaceSectionSettings).toHaveBeenCalledWith(
      SECTION.id,
      3,
      DEFAULT_SECTION_SETTINGS,
    );
    expect(navigateSpy).toHaveBeenCalledWith(['/courses', 'cohort-1', 'general']);
  });

  it('uses the revision returned by the core update before saving settings', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.save({
      title: 'Unidad editada',
      description: 'Nuevo resumen',
      isVisible: false,
      settings: DEFAULT_SECTION_SETTINGS,
    });

    expect(service.updateSection).toHaveBeenCalledWith(SECTION.id, {
      title: 'Unidad editada',
      description: 'Nuevo resumen',
      isVisible: false,
    });
    expect(service.replaceSectionSettings).toHaveBeenCalledWith(
      SECTION.id,
      4,
      DEFAULT_SECTION_SETTINGS,
    );
    expect(navigateSpy).toHaveBeenCalledWith(['/courses', 'cohort-1', 'general']);
  });

  it('returns to the cohort general page', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.goBack();

    expect(navigateSpy).toHaveBeenCalledWith(['/courses', 'cohort-1', 'general']);
  });

  it('does not read the resource value after the content listing fails', () => {
    contentService.value.mockClear();
    contentService.error.set(new HttpErrorResponse({ status: 404, statusText: 'Not Found' }));
    contentService.value.mockImplementation(() => {
      throw new Error('Resource value must not be read while it is in an error state.');
    });

    expect(fixture.componentInstance.sectionContents()).toEqual([]);
    expect(contentService.value).not.toHaveBeenCalled();
    expect(fixture.componentInstance.contentFeedback()).toBe('');
  });

  it('opens and persists restrictions from the settings screen', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const configuration: SectionRestrictionConfiguration = {
      operator: 'ALL',
      onUnmet: 'LOCKED',
      conditions: [{ type: 'DATE', from: '2026-10-01T09:00:00-03:00' }],
    };

    compiled.querySelector<HTMLElement>('.restrictions-footer generic-button')?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.isRestrictionsOpen()).toBe(true);
    expect(compiled.querySelector('app-section-restriction-editor')).toBeTruthy();
    expect(
      fixture.componentInstance.availablePrerequisiteSections().map(section => section.id),
    ).toEqual(['7aa28d82-c436-48e1-8181-c530ec214f89', '9aa28d82-c436-48e1-8181-c530ec214f89']);
    expect(fixture.componentInstance.availableCohortGroups().map(group => group.id)).toEqual([
      '11111111-1111-4111-8111-111111111111',
    ]);

    fixture.componentInstance.saveRestrictions(configuration);

    expect(restrictionService.replaceRestrictions).toHaveBeenCalledWith(SECTION.id, configuration);
    expect(fixture.componentInstance.isRestrictionsOpen()).toBe(false);
    expect(fixture.componentInstance.successMessage()).toContain('restricciones');
  });

  it('keeps the persisted prerequisite when the restrictions editor is reopened', () => {
    const configuration: SectionRestrictionConfiguration = {
      operator: 'ALL',
      onUnmet: 'LOCKED',
      conditions: [
        {
          type: 'SECTION_COMPLETED',
          requiredSectionId: '7aa28d82-c436-48e1-8181-c530ec214f89',
        },
      ],
    };

    fixture.componentInstance.openRestrictions();
    fixture.componentInstance.saveRestrictions(configuration);
    fixture.componentInstance.openRestrictions();
    fixture.detectChanges();

    expect(fixture.componentInstance.currentRestrictions()).toEqual(configuration);
    const editorDebugElement = fixture.debugElement.query(
      By.directive(SectionRestrictionEditorComponent),
    );
    const editor = editorDebugElement.componentInstance as SectionRestrictionEditorComponent;
    expect(editor.conditions()[0].requiredSectionId).toBe('7aa28d82-c436-48e1-8181-c530ec214f89');
    const selects = editorDebugElement.queryAll(By.directive(GenericSelect));
    expect((selects[0].componentInstance as GenericSelect).value()).toBe(
      '7aa28d82-c436-48e1-8181-c530ec214f89',
    );
    const compiled = fixture.nativeElement as HTMLElement;
    const prerequisiteField = Array.from(
      compiled.querySelectorAll<HTMLElement>('app-section-restriction-editor generic-select'),
    ).find(field => field.textContent?.includes('Sección que debe completar primero'));
    expect(prerequisiteField?.querySelector('select')?.value).toBe(
      '7aa28d82-c436-48e1-8181-c530ec214f89',
    );
  });

  it('shows only previous sibling subsections when configuring a subsection', () => {
    const currentSubsection: SectionResponse = {
      ...SECTION,
      id: '9aa28d82-c436-48e1-8181-c530ec214f89',
      title: 'Subsección siguiente',
      parentSectionId: SECTION.id,
      orderIndex: 2,
    };
    service.value.set(currentSubsection);
    fixture.componentRef.setInput('sectionId', currentSubsection.id);
    fixture.detectChanges();

    expect(
      fixture.componentInstance.availablePrerequisiteSections().map(section => section.id),
    ).toEqual(['7aa28d82-c436-48e1-8181-c530ec214f89']);
  });

  // The backend text is never shown (it can carry technical ids): each status has its own copy.
  const apiErrors: readonly { status: number; code: string; message: string; shown: string }[] = [
    {
      status: 400,
      code: 'BAD_REQUEST',
      message: 'La dependencia 7aa28d82-c436-48e1-8181-c530ec214f89 genera un ciclo.',
      shown: 'No se pudo guardar la configuración de la sección.',
    },
    {
      status: 403,
      code: 'FORBIDDEN',
      message: 'No tenés permisos para cambiar las restricciones.',
      shown: 'No tenés permisos para modificar esta sección.',
    },
    {
      status: 404,
      code: 'NOT_FOUND',
      message: 'La sección requerida no existe.',
      shown: 'La sección ya no existe o no está activa.',
    },
  ];

  for (const apiError of apiErrors) {
    it(`keeps the editor open and shows a translated message for a ${apiError.status} response`, () => {
      restrictionService.replaceRestrictions.mockReturnValueOnce(
        throwError(
          () =>
            new HttpErrorResponse({
              status: apiError.status,
              error: apiError,
            }),
        ),
      );
      fixture.componentInstance.openRestrictions();

      fixture.componentInstance.saveRestrictions(EMPTY_SECTION_RESTRICTIONS);

      expect(fixture.componentInstance.isRestrictionsOpen()).toBe(true);
      expect(fixture.componentInstance.restrictionSaveError()).toBe(apiError.shown);
    });
  }

  describe('publishing a section file', () => {
    it('shows a clear error message when the backend rejects the file type (400)', () => {
      contentService.publish.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 400,
              error: {
                detail: 'Allowed types: PDF, DOC, DOCX, TXT, PNG, JPEG, WEBP, HTML, Markdown.',
              },
            }),
        ),
      );

      fixture.componentRef.setInput('tab', 'resources');
      fixture.detectChanges();

      const file = new File(['content'], 'sample.xyz', { type: 'application/octet-stream' });
      fixture.componentInstance.publishFile(file);
      fixture.detectChanges();

      expect(fixture.componentInstance.contentRequestError()).toContain(
        'Tipo de archivo no permitido',
      );
    });
  });
});
