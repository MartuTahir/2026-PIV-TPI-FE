import { DOCUMENT } from '@angular/common';
import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  CONTENT_PREVIEW_LOADER,
  type ContentPreview,
  type ContentPreviewKind,
} from '../../data-access/content-preview';
import { CourseContent, CourseContentDownload } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import { ContentPreviewPageComponent } from './content-preview-page.component';

const PDF: CourseContent = {
  id: 'content-1',
  courseCohortId: 'cohort-1',
  courseSectionId: 'section-1',
  type: 'FILE',
  title: 'Guía de estudio',
  externalUrl: null,
  fileName: 'guia.pdf',
  contentType: 'application/pdf',
  size: 2048,
  status: 'READY',
  createdDatetime: '2026-10-10T12:00:00Z',
};

const DOCX: CourseContent = {
  ...PDF,
  id: 'content-2',
  title: 'Consigna',
  fileName: 'consigna.docx',
  contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

class CourseContentServiceStub {
  readonly contentsValue = signal<CourseContent[] | undefined>([PDF, DOCX]);
  readonly contentsError = signal<unknown>(undefined);
  readonly cohortIdSignal: {
    fn?: () => string | undefined;
    section?: () => string | undefined;
    all?: () => boolean;
  } = {};
  readonly contentsResource = {
    value: this.contentsValue,
    isLoading: signal(false),
    error: this.contentsError,
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<CourseContent[] | undefined>;

  readonly listContents = vi.fn(
    (
      cohortId: () => string | undefined,
      sectionId: () => string | undefined,
      includeSections: () => boolean,
    ) => {
      this.cohortIdSignal.fn = cohortId;
      this.cohortIdSignal.section = sectionId;
      this.cohortIdSignal.all = includeSections;
      return this.contentsResource;
    },
  );
  readonly getDownloadUrl = vi.fn<
    (_contentId: string, _inline: boolean) => Observable<CourseContentDownload>
  >(() => of({ url: 'https://storage.test/guia.pdf', expiresAt: '2026-10-10T12:30:00Z' }));
}

describe('ContentPreviewPageComponent', () => {
  let fixture: ComponentFixture<ContentPreviewPageComponent>;
  let service: CourseContentServiceStub;
  let loadPreview: ReturnType<
    typeof vi.fn<(kind: ContentPreviewKind, url: string) => Promise<ContentPreview>>
  >;

  beforeEach(async () => {
    service = new CourseContentServiceStub();
    loadPreview = vi.fn(() =>
      Promise.resolve<ContentPreview>({ kind: 'pdf', objectUrl: 'blob:x' }),
    );
    await TestBed.configureTestingModule({
      imports: [ContentPreviewPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CourseContentService, useValue: service },
        { provide: CONTENT_PREVIEW_LOADER, useFactory: () => loadPreview },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'cohort-1' }) } },
      ],
    }).compileComponents();
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    fixture = TestBed.createComponent(ContentPreviewPageComponent);
  });

  afterEach(() => vi.restoreAllMocks());

  async function open(contentId: string): Promise<HTMLElement> {
    fixture.componentRef.setInput('contentId', contentId);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('looks the file up among every content of the course when the section is unknown', async () => {
    await open(PDF.id);

    expect(service.cohortIdSignal.fn?.()).toBe('cohort-1');
    expect(service.cohortIdSignal.section?.()).toBeUndefined();
    expect(service.cohortIdSignal.all?.()).toBe(true);
  });

  it('looks the file up in its own section when the link says it', async () => {
    fixture.componentRef.setInput('sectionId', 'section-1');
    await open(PDF.id);

    expect(service.cohortIdSignal.section?.()).toBe('section-1');
    expect(service.cohortIdSignal.all?.()).toBe(false);
  });

  it('shows a PDF inside the page from an inline signed URL', async () => {
    const host = await open(PDF.id);

    expect(host.querySelector('h1')?.textContent).toContain('Guía de estudio');
    expect(host.textContent).toContain('guia.pdf · Archivo · 2 KB');
    expect(service.getDownloadUrl).toHaveBeenCalledWith(PDF.id, true);
    expect(loadPreview).toHaveBeenCalledWith(
      'pdf',
      'https://storage.test/guia.pdf',
      expect.anything(),
    );
    expect(host.querySelector('app-content-preview iframe')?.getAttribute('src')).toBe('blob:x');
  });

  it('does not read a Word file and offers its download instead', async () => {
    const host = await open(DOCX.id);

    expect(service.getDownloadUrl).not.toHaveBeenCalled();
    expect(loadPreview).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Este archivo no tiene vista previa');
    expect(host.textContent).toContain('Descargar');
    expect(host.textContent).toContain('Abrir en pestaña nueva');
  });

  it('offers a retry when the preview cannot be read', async () => {
    loadPreview.mockRejectedValue(new Error('storage down'));

    const host = await open(PDF.id);

    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'No pudimos mostrar la vista previa',
    );
  });

  it('says the file was not found when the course does not list it', async () => {
    const host = await open('missing');

    expect(host.textContent).toContain('No encontramos este archivo');
    expect(service.getDownloadUrl).not.toHaveBeenCalled();
  });

  it('goes back to the local page the user came from, and to the course otherwise', () => {
    fixture.componentRef.setInput('returnUrl', '/courses/cohort-1/sections/section-1?tab=x');
    expect(fixture.componentInstance.backLink()).toBe('/courses/cohort-1/sections/section-1');

    fixture.componentRef.setInput('returnUrl', 'https://evil.example');
    expect(fixture.componentInstance.backLink()).toBe('/courses/cohort-1/general');
  });

  it('opens the file in a new tab from an inline signed URL', () => {
    const browserWindow = TestBed.inject(DOCUMENT).defaultView ?? window;
    const replace = vi.fn();
    const popup = {
      opener: browserWindow,
      document: { title: '' },
      location: { replace },
      close: vi.fn(),
    } as unknown as Window;
    vi.spyOn(browserWindow, 'open').mockReturnValue(popup);

    fixture.componentInstance.openInNewTab(PDF);

    expect(service.getDownloadUrl).toHaveBeenCalledWith(PDF.id, true);
    expect(popup.opener).toBeNull();
    expect(replace).toHaveBeenCalledWith('https://storage.test/guia.pdf');
    expect(fixture.componentInstance.pendingAction()).toBeNull();
  });

  it('says so when the browser blocks the new tab', () => {
    const browserWindow = TestBed.inject(DOCUMENT).defaultView ?? window;
    vi.spyOn(browserWindow, 'open').mockReturnValue(null);

    fixture.componentInstance.openInNewTab(PDF);

    expect(service.getDownloadUrl).not.toHaveBeenCalled();
    expect(fixture.componentInstance.actionError()).toContain('bloqueó');
  });

  it('asks for an attachment URL to download, and explains a failure', () => {
    service.getDownloadUrl.mockReturnValue(throwError(() => new Error('down')));

    fixture.componentInstance.download(DOCX);

    expect(service.getDownloadUrl).toHaveBeenCalledWith(DOCX.id, false);
    expect(fixture.componentInstance.pendingAction()).toBeNull();
    expect(fixture.componentInstance.actionError()).toContain('No pudimos generar el acceso');
  });
});
