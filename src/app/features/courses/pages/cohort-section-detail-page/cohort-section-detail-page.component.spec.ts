import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { fakeHttpResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SectionResponse,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { CohortSectionDetailPageComponent } from './cohort-section-detail-page.component';
import { provideRoadmapEditorTesting } from '../../../roadmap/embeds/roadmap-editor.testing';

const SECTION: SectionResponse = {
  id: 'sec-1',
  courseCohortId: 'cohort-1',
  title: 'Unidad 1',
  description: 'Contenido inicial',
  orderIndex: 0,
  isVisible: true,
  isActive: true,
  activeActivityCount: 4,
  settings: DEFAULT_SECTION_SETTINGS_RESPONSE,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const SUBSECTION = { title: 'Unidad 1.1', description: '', isVisible: true };

function sectionProblem(overrides: Partial<ProblemDetails>): ApiError {
  return new ApiError(
    {
      type: 'about:blank',
      title: 'Conflict',
      status: 409,
      detail: 'Section sec-1 cannot have more children',
      instance: '/course/course-cohorts/cohort-1/sections',
      requestId: 'req-1',
      ...overrides,
    },
    null,
  );
}

class FacadeStub {
  readonly cohort = signal<{ id: string } | null>({ id: 'cohort-1' });
  readonly canWrite = signal(true);
  readonly isStudent = signal(false);
}

class SectionsServiceStub {
  // Like Angular's httpResource, `value()` throws while the request is in error.
  readonly sectionResource = fakeHttpResource<SectionResponse | undefined>(SECTION);
  readonly listResource = fakeHttpResource<{ content: SectionResponse[] }>({ content: [SECTION] });
  readonly value = this.sectionResource.value;
  readonly loading = this.sectionResource.isLoading;
  readonly error = this.sectionResource.error;

  getSectionById(): HttpResourceRef<SectionResponse | undefined> {
    return this.sectionResource as unknown as HttpResourceRef<SectionResponse | undefined>;
  }

  listAllCohortSections(): HttpResourceRef<{ content: SectionResponse[] }> {
    return this.listResource as unknown as HttpResourceRef<{ content: SectionResponse[] }>;
  }

  createSection(): Observable<SectionResponse> {
    return of(SECTION);
  }
}

describe('CohortSectionDetailPageComponent', () => {
  let fixture: ComponentFixture<CohortSectionDetailPageComponent>;
  let component: CohortSectionDetailPageComponent;
  let compiled: HTMLElement;
  let service: SectionsServiceStub;
  let facade: FacadeStub;

  beforeEach(async () => {
    service = new SectionsServiceStub();
    facade = new FacadeStub();
    await TestBed.configureTestingModule({
      imports: [CohortSectionDetailPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: SectionsService, useValue: service },
        { provide: CohortContextFacade, useValue: facade },
        provideRoadmapEditorTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortSectionDetailPageComponent);
    component = fixture.componentInstance;
    compiled = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('sectionId', 'sec-1');
    fixture.detectChanges();
  }, 30000);

  it('renders the section detail on success', () => {
    expect(compiled.querySelector('app-page generic-title')?.textContent).toContain('Unidad 1');
    expect(compiled.textContent).toContain('Contenido inicial');
    expect(compiled.textContent).not.toContain('Orden');
    expect(compiled.textContent).not.toContain('Actividades activas');
    expect(compiled.textContent).not.toContain('Visibilidad');
    expect(compiled.textContent).toContain('Añadir a la sección');
  });

  it('shows the visibility badge to the teaching staff', () => {
    expect(compiled.querySelector('.detail-header generic-badge')?.textContent).toContain(
      'Visible',
    );
  });

  it('hides the visibility badge from students', () => {
    facade.isStudent.set(true);
    fixture.detectChanges();

    expect(compiled.querySelector('.detail-header generic-badge')).toBeNull();
    expect(compiled.querySelector('app-page generic-title')?.textContent).toContain('Unidad 1');
  });

  it('shows the page loading state', () => {
    service.loading.set(true);
    fixture.detectChanges();
    expect(compiled.querySelector('generic-page-loading')).toBeTruthy();
  });

  it('announces the loading state with an h2 outside the aria-live main', () => {
    service.loading.set(true);
    fixture.detectChanges();

    const pageLoading = compiled.querySelector('generic-page-loading');
    expect(pageLoading?.querySelector('[role="heading"][aria-level="2"]')).toBeTruthy();
    expect(pageLoading?.querySelector('[role="heading"][aria-level="1"]')).toBeNull();
    expect(pageLoading?.closest('[aria-live]')).toBeNull();
    expect(compiled.querySelector('.detail-body .section-detail')).toBeNull();
  });

  it('keeps the page loading live region mounted after the load ends', () => {
    service.loading.set(true);
    fixture.detectChanges();
    const pageLoading = compiled.querySelector('generic-page-loading');

    service.loading.set(false);
    fixture.detectChanges();

    expect(compiled.querySelector('generic-page-loading')).toBe(pageLoading);
    expect(pageLoading?.querySelector('[role="heading"]')).toBeNull();
  });

  it('shows the error callout with retry', () => {
    service.error.set(new Error('boom'));
    fixture.detectChanges();
    expect(compiled.querySelector('generic-callout[tone="danger"]')).toBeTruthy();

    component.reload();
    expect(service.sectionResource.reload).toHaveBeenCalled();
  });

  it('shows the error callout to a student when the sections fail and retries the list', () => {
    facade.canWrite.set(false);
    facade.isStudent.set(true);
    service.listResource.error.set(new Error('GET /sections failed'));
    fixture.detectChanges();

    expect(compiled.querySelector('generic-callout[tone="danger"]')).toBeTruthy();
    expect(component.section()).toBeUndefined();

    component.reload();
    expect(service.listResource.reload).toHaveBeenCalled();
    expect(service.sectionResource.reload).not.toHaveBeenCalled();
  });

  it('keeps "Añadir a la sección" for the staff when only the sections list fails', () => {
    service.listResource.error.set(new Error('GET /sections failed'));
    fixture.detectChanges();

    expect(component.currentDepth()).toBe(1);
    expect(compiled.textContent).toContain('Añadir a la sección');
  });

  it('navigates to roadmap when openInRoadmap is called', () => {
    const router = TestBed.inject(Router);
    let navigated: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      navigated = [...commands];
      return Promise.resolve(true);
    };

    component.openInRoadmap();
    expect(navigated).toEqual(['/roadmap/play', 'cohort-1', 'sec-1']);
  });

  it('explains a refused subsection with the text of the backend code', () => {
    service.createSection = (): Observable<SectionResponse> =>
      throwError(() =>
        sectionProblem({ code: 'COURSE_SECTION_NESTING_NOT_ALLOWED', params: { max: 3 } }),
      );

    component.createSubsection(SUBSECTION);

    expect(component.subsectionCreateError()).toBe(
      'Las subsecciones se pueden anidar hasta 3 niveles.',
    );
  });

  it('shows what to do when the subsection fails without a code', () => {
    service.createSection = (): Observable<SectionResponse> => throwError(() => sectionProblem({}));

    component.createSubsection(SUBSECTION);

    expect(component.subsectionCreateError()).toBe(
      'No se pudo crear la subsección. Revisá el título y volvé a intentar; si sigue pasando, recargá la página.',
    );
  });

  it('toggles subsection disclosure state', () => {
    expect(component.isSubsectionOpen('subsection-1')).toBe(false);

    component.setSubsectionOpen('subsection-1', true);
    expect(component.isSubsectionOpen('subsection-1')).toBe(true);

    component.setSubsectionOpen('subsection-1', false);
    expect(component.isSubsectionOpen('subsection-1')).toBe(false);
  });

  describe('text written in Markdown', () => {
    const markdownSection = (description: string): SectionResponse => ({
      ...SECTION,
      description,
      settings: {
        ...SECTION.settings,
        content: { format: 'MARKDOWN', html: '# Tema\n\nTexto con **negrita**' },
      },
    });

    it('renders it as Markdown when it is shown from the section content', () => {
      service.value.set(markdownSection(''));
      fixture.detectChanges();

      expect(compiled.querySelector('.section-description h2')?.textContent).toBe('Tema');
      expect(compiled.querySelector('.section-description strong')?.textContent).toBe('negrita');
      expect(compiled.textContent).not.toContain('**negrita**');
      expect(compiled.textContent).not.toContain('# Tema');
    });

    it('keeps showing the summary first when the section has one', () => {
      service.value.set(markdownSection('Resumen de la unidad'));
      fixture.detectChanges();

      expect(compiled.querySelector('app-section-markdown')).toBeNull();
      expect(compiled.querySelector('.section-description')?.textContent).toContain(
        'Resumen de la unidad',
      );
    });

    it('does not use the Markdown view for an HTML section', () => {
      service.value.set({
        ...SECTION,
        description: '',
        settings: {
          ...SECTION.settings,
          content: { format: 'HTML', html: '<p>Cuerpo en HTML</p>' },
        },
      });
      fixture.detectChanges();

      expect(compiled.querySelector('app-section-markdown')).toBeNull();
      expect(compiled.querySelector('.section-description')?.textContent).toContain(
        'Cuerpo en HTML',
      );
    });
  });
});
