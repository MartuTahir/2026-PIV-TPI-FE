import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseContent, CourseContentDownload } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import {
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SectionResponse,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { CohortSectionDetailPageComponent } from './cohort-section-detail-page.component';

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

const MOCK_FILE_CONTENT: CourseContent = {
  id: 'cnt-1',
  courseCohortId: 'cohort-1',
  courseSectionId: 'sec-1',
  type: 'FILE',
  title: 'Guía de Ejercicios',
  fileName: 'guia1.pdf',
  contentType: 'application/pdf',
  size: 1048576,
  status: 'READY',
  externalUrl: null,
  createdDatetime: '2026-01-01T00:00:00Z',
};

const MOCK_LINK_CONTENT: CourseContent = {
  id: 'cnt-2',
  courseCohortId: 'cohort-1',
  courseSectionId: 'sec-1',
  type: 'LINK',
  title: 'Documentación Oficial',
  fileName: null,
  contentType: null,
  size: null,
  status: 'READY',
  externalUrl: 'https://angular.dev',
  createdDatetime: '2026-01-01T00:00:00Z',
};

const MOCK_UNSAFE_LINK_CONTENT: CourseContent = {
  id: 'cnt-3',
  courseCohortId: 'cohort-1',
  courseSectionId: 'sec-1',
  type: 'LINK',
  title: 'Enlace Malicioso',
  fileName: null,
  contentType: null,
  size: null,
  status: 'READY',
  externalUrl: 'javascript:alert("pwned")',
  createdDatetime: '2026-01-01T00:00:00Z',
};

class FacadeStub {
  readonly cohort = signal<{ id: string } | null>({ id: 'cohort-1' });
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
}

class CourseContentServiceStub {
  readonly contentsValue = signal<CourseContent[] | undefined>([]);
  readonly contentsLoading = signal(false);
  readonly contentsError = signal<unknown>(undefined);

  listSectionContents(): HttpResourceRef<CourseContent[] | undefined> {
    return {
      value: this.contentsValue,
      isLoading: this.contentsLoading,
      error: this.contentsError,
      reload: () => true,
    } as unknown as HttpResourceRef<CourseContent[] | undefined>;
  }

  getDownloadUrl(_id: string, _forceDownload = false): Observable<CourseContentDownload> {
    return of<CourseContentDownload>({
      url: 'https://downloads.example.com/guia1.pdf',
      expiresAt: '2026-12-31T00:00:00Z',
    });
  }
}

describe('CohortSectionDetailPageComponent', () => {
  let fixture: ComponentFixture<CohortSectionDetailPageComponent>;
  let component: CohortSectionDetailPageComponent;
  let compiled: HTMLElement;
  let service: SectionsServiceStub;
  let contentService: CourseContentServiceStub;

  beforeEach(async () => {
    service = new SectionsServiceStub();
    contentService = new CourseContentServiceStub();
    vi.spyOn(window, 'open').mockReturnValue(null);

    await TestBed.configureTestingModule({
      imports: [CohortSectionDetailPageComponent],
      providers: [
        provideRouter([]),
        { provide: SectionsService, useValue: service },
        { provide: CourseContentService, useValue: contentService },
        { provide: CohortContextFacade, useValue: new FacadeStub() },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortSectionDetailPageComponent);
    component = fixture.componentInstance;
    compiled = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('sectionId', 'sec-1');
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the section detail on success', () => {
    expect(compiled.querySelector('.detail-title')?.textContent).toContain('Unidad 1');
    expect(compiled.textContent).toContain('Contenido inicial');
    expect(compiled.textContent).toContain('4');
  });

  it('shows the loading spinner', () => {
    service.loading.set(true);
    fixture.detectChanges();
    expect(compiled.querySelector('generic-spinner')).toBeTruthy();
  });

  it('shows the error callout with retry', () => {
    service.error.set(new Error('boom'));
    fixture.detectChanges();
    expect(compiled.querySelector('generic-callout[tone="red"]')).toBeTruthy();
  });

  it('navigates back to the sections list', () => {
    const router = TestBed.inject(Router);
    let navigated: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      navigated = [...commands];
      return Promise.resolve(true);
    };

    component.goBack();
    expect(navigated).toEqual(['/courses', 'cohort-1', 'sections']);
  });

  it('navigates to the 3D roadmap', () => {
    const router = TestBed.inject(Router);
    let navigated: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      navigated = [...commands];
      return Promise.resolve(true);
    };

    component.openInRoadmap();
    expect(navigated).toEqual(['/roadmap/play', 'cohort-1', 'sec-1']);
  });

  it('renders empty state when section has no materials', () => {
    contentService.contentsValue.set([]);
    fixture.detectChanges();
    expect(compiled.querySelector('generic-empty-state')).toBeTruthy();
    expect(compiled.textContent).toContain('Sin materiales adjuntos');
  });

  it('renders materials list when materials are present', () => {
    contentService.contentsValue.set([MOCK_FILE_CONTENT, MOCK_LINK_CONTENT]);
    fixture.detectChanges();

    const cards = compiled.querySelectorAll('.material-card');
    expect(cards.length).toBe(2);
    expect(compiled.textContent).toContain('Guía de Ejercicios');
    expect(compiled.textContent).toContain('Documentación Oficial');
    expect(compiled.textContent).toMatch(/1[,.]0\s*MB/);
    expect(compiled.textContent).toContain('angular.dev');
  });

  it('shows spinner when materials are loading', () => {
    contentService.contentsLoading.set(true);
    fixture.detectChanges();

    expect(compiled.querySelector('.loading-materials generic-spinner')).toBeTruthy();
  });

  it('opens safe external link in new window with noopener,noreferrer', () => {
    component.openContent(MOCK_LINK_CONTENT);
    expect(window.open).toHaveBeenCalledWith(
      'https://angular.dev',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('rejects unsafe external link scheme and does not open window', () => {
    component.openContent(MOCK_UNSAFE_LINK_CONTENT);
    expect(window.open).not.toHaveBeenCalled();
  });

  it('downloads file content and opens url with noopener,noreferrer', () => {
    const downloadSpy = vi.spyOn(contentService, 'getDownloadUrl');
    component.openContent(MOCK_FILE_CONTENT);

    expect(downloadSpy).toHaveBeenCalledWith('cnt-1', false);
    expect(window.open).toHaveBeenCalledWith(
      'https://downloads.example.com/guia1.pdf',
      '_blank',
      'noopener,noreferrer',
    );
    expect(component.downloadError()).toBe('');
  });

  it('sets downloadError callout when file download url request fails', () => {
    vi.spyOn(contentService, 'getDownloadUrl').mockReturnValue(
      throwError(() => new Error('Download failed')),
    );

    component.openContent(MOCK_FILE_CONTENT);
    fixture.detectChanges();

    expect(component.downloadError()).toBe('No se pudo generar el enlace de descarga del archivo.');
    expect(compiled.textContent).toContain('No se pudo generar el enlace de descarga del archivo.');
    expect(window.open).not.toHaveBeenCalled();
  });
});
