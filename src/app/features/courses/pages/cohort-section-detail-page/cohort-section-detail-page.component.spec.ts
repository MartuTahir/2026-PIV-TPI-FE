import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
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

class FacadeStub {
  readonly cohort = signal<{ id: string } | null>({ id: 'cohort-1' });
  readonly canWrite = signal(true);
  readonly isStudent = signal(false);
}

class SectionsServiceStub {
  readonly value = signal<SectionResponse | undefined>(SECTION);
  readonly loading = signal(false);
  readonly error = signal<unknown>(undefined);

  getSectionById(): HttpResourceRef<SectionResponse | undefined> {
    return {
      value: this.value,
      isLoading: this.loading,
      error: this.error,
      reload: () => true,
    } as unknown as HttpResourceRef<SectionResponse | undefined>;
  }

  listCohortSections(): HttpResourceRef<{ content: SectionResponse[] }> {
    return {
      value: signal({ content: [SECTION] }),
      isLoading: signal(false),
      error: signal<unknown>(undefined),
      reload: () => true,
    } as unknown as HttpResourceRef<{ content: SectionResponse[] }>;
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
  });

  it('renders the section detail on success', () => {
    expect(compiled.querySelector('.detail-title')?.textContent).toContain('Unidad 1');
    expect(compiled.textContent).toContain('Contenido inicial');
    expect(compiled.textContent).not.toContain('Orden');
    expect(compiled.textContent).not.toContain('Actividades activas');
    expect(compiled.textContent).not.toContain('Visibilidad');
    expect(compiled.textContent).toContain('Añadir contenido');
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
    expect(compiled.querySelector('.detail-title')?.textContent).toContain('Unidad 1');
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
