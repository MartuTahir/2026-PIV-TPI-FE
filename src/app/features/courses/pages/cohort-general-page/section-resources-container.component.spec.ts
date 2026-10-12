import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Observable, Subject, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CourseContent, CourseContentDownload } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import { SectionResourcesContainerComponent } from './section-resources-container.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

const FILE_CONTENT: CourseContent = {
  id: 'content-1',
  courseCohortId: 'cohort-1',
  courseSectionId: 'section-1',
  type: 'FILE',
  title: 'Guía.pdf',
  externalUrl: null,
  fileName: 'guia.pdf',
  contentType: 'application/pdf',
  size: 2048,
  status: 'READY',
  createdDatetime: '2026-10-10T12:00:00Z',
};

class CourseContentServiceStub {
  readonly contentsValue = signal<CourseContent[] | undefined>([FILE_CONTENT]);
  readonly contentsResource = {
    value: this.contentsValue,
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    reload: vi.fn<() => void>(),
  } as unknown as HttpResourceRef<CourseContent[] | undefined>;
  cohortIdSignal: (() => string | undefined) | undefined;
  sectionIdSignal: (() => string | undefined) | undefined;

  readonly listSectionContents = vi.fn(
    (cohortId: () => string | undefined, sectionId: () => string | undefined) => {
      this.cohortIdSignal = cohortId;
      this.sectionIdSignal = sectionId;
      return this.contentsResource;
    },
  );
  readonly getDownloadUrl = vi.fn<
    (_contentId: string, _inline: boolean) => Observable<CourseContentDownload>
  >(() =>
    of({
      url: 'https://storage.test/files/guia.pdf',
      expiresAt: '2026-10-10T12:30:00Z',
    }),
  );
}

describe('SectionResourcesContainerComponent', () => {
  let fixture: ComponentFixture<SectionResourcesContainerComponent>;
  let service: CourseContentServiceStub;

  beforeEach(async () => {
    service = new CourseContentServiceStub();
    await TestBed.configureTestingModule({
      imports: [SectionResourcesContainerComponent],
      providers: [provideSpanishI18n(), { provide: CourseContentService, useValue: service }],
    }).compileComponents();

    fixture = TestBed.createComponent(SectionResourcesContainerComponent);
    fixture.componentRef.setInput('courseCohortId', 'cohort-1');
    fixture.componentRef.setInput('courseSectionId', 'section-1');
    fixture.detectChanges();
  });

  afterEach(() => vi.restoreAllMocks());

  it('loads ready resources for the supplied cohort and section', () => {
    expect(service.cohortIdSignal?.()).toBe('cohort-1');
    expect(service.sectionIdSignal?.()).toBe('section-1');

    service.contentsValue.set([{ ...FILE_CONTENT, status: 'PENDING' }, FILE_CONTENT]);

    expect(fixture.componentInstance.contents()).toEqual([FILE_CONTENT]);
  });

  it('opens a file in a new tab and requests an inline download URL', () => {
    const replace = vi.fn();
    const popup = {
      opener: window,
      document: { title: '' },
      location: { replace },
      close: vi.fn(),
    } as unknown as Window;
    vi.spyOn(window, 'open').mockReturnValue(popup);

    fixture.componentInstance.openFile(FILE_CONTENT);

    expect(service.getDownloadUrl).toHaveBeenCalledWith(FILE_CONTENT.id, true);
    expect(popup.opener).toBeNull();
    expect(popup.document.title).toBe('Abriendo archivo...');
    expect(replace).toHaveBeenCalledWith('https://storage.test/files/guia.pdf');
    expect(fixture.componentInstance.openingContentId()).toBeNull();
    expect(fixture.componentInstance.fileOpenError()).toBe('');
  });

  it('shows an error without requesting a URL when the browser blocks the popup', () => {
    vi.spyOn(window, 'open').mockReturnValue(null);

    fixture.componentInstance.openFile(FILE_CONTENT);

    expect(service.getDownloadUrl).not.toHaveBeenCalled();
    expect(fixture.componentInstance.openingContentId()).toBeNull();
    expect(fixture.componentInstance.fileOpenError()).toContain('bloqueó');
  });

  it('closes the popup and clears the opening state when the URL request fails', () => {
    const download = new Subject<CourseContentDownload>();
    service.getDownloadUrl.mockReturnValue(download);
    const popup = {
      opener: window,
      document: { title: '' },
      location: { replace: vi.fn() },
      close: vi.fn(),
    } as unknown as Window;
    vi.spyOn(window, 'open').mockReturnValue(popup);

    fixture.componentInstance.openFile(FILE_CONTENT);

    expect(fixture.componentInstance.openingContentId()).toBe(FILE_CONTENT.id);

    download.error(new Error('Storage unavailable'));

    expect(popup.close).toHaveBeenCalled();
    expect(fixture.componentInstance.openingContentId()).toBeNull();
    expect(fixture.componentInstance.fileOpenError()).toContain('No pudimos generar el acceso');
  });
});
