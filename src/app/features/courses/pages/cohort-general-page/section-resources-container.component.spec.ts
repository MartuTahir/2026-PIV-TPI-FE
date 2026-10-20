import { DOCUMENT } from '@angular/common';
import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';

import { Observable, Subject, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseContent, CourseContentDownload } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import type { Activity } from '../../../roadmap/data-access/roadmap/roadmap.models';
import { ChallengeAttemptService } from '../../../roadmap/data-access/challenge-attempt/challenge-attempt.service';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import { RoadmapSectionNodesComponent } from '../../../roadmap/embeds';
import { provideRoadmapEditorTesting } from '../../../roadmap/embeds/roadmap-editor.testing';
import { SectionResourcesContainerComponent } from './section-resources-container.component';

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
  const attemptOpening = signal(false);
  let browserWindow: Window;

  beforeEach(async () => {
    service = new CourseContentServiceStub();
    await TestBed.configureTestingModule({
      imports: [SectionResourcesContainerComponent],
      providers: [
        provideSpanishI18n(),
        provideRoadmapEditorTesting(),
        { provide: CourseContentService, useValue: service },
        { provide: ChallengeAttemptService, useValue: { opening: attemptOpening, open: vi.fn() } },
      ],
    }).compileComponents();
    browserWindow = TestBed.inject(DOCUMENT).defaultView ?? window;

    fixture = TestBed.createComponent(SectionResourcesContainerComponent);
    fixture.componentRef.setInput('courseCohortId', 'cohort-1');
    fixture.componentRef.setInput('courseSectionId', 'section-1');
    fixture.detectChanges();
  });

  afterEach(() => {
    attemptOpening.set(false);
    vi.restoreAllMocks();
  });

  it('announces that the challenge is opening only while the attempt service is busy', () => {
    const status = (): HTMLElement | null =>
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="challenge-opening"]');
    expect(status()?.getAttribute('role')).toBe('status');
    expect(status()?.textContent?.trim()).toBe('');

    attemptOpening.set(true);
    fixture.detectChanges();

    expect(status()?.textContent).toContain('Abriendo el desafío');
  });

  it('loads ready resources for the supplied cohort and section', () => {
    expect(service.cohortIdSignal?.()).toBe('cohort-1');
    expect(service.sectionIdSignal?.()).toBe('section-1');

    service.contentsValue.set([{ ...FILE_CONTENT, status: 'PENDING' }, FILE_CONTENT]);

    expect(fixture.componentInstance.contents()).toEqual([FILE_CONTENT]);
  });

  it('opens a file in a new tab and requests an inline download URL', () => {
    const replace = vi.fn();
    const popup = {
      opener: browserWindow,
      document: { title: '' },
      location: { replace },
      close: vi.fn(),
    } as unknown as Window;
    vi.spyOn(browserWindow, 'open').mockReturnValue(popup);

    fixture.componentInstance.openFile(FILE_CONTENT);

    expect(service.getDownloadUrl).toHaveBeenCalledWith(FILE_CONTENT.id, true);
    expect(popup.opener).toBeNull();
    expect(popup.document.title).toBe('Abriendo archivo...');
    expect(replace).toHaveBeenCalledWith('https://storage.test/files/guia.pdf');
    expect(fixture.componentInstance.openingContentId()).toBeNull();
    expect(fixture.componentInstance.fileOpenError()).toBe('');
  });

  it('shows an error without requesting a URL when the browser blocks the popup', () => {
    vi.spyOn(browserWindow, 'open').mockReturnValue(null);

    fixture.componentInstance.openFile(FILE_CONTENT);

    expect(service.getDownloadUrl).not.toHaveBeenCalled();
    expect(fixture.componentInstance.openingContentId()).toBeNull();
    expect(fixture.componentInstance.fileOpenError()).toContain('bloqueó');
  });

  it('closes the popup and clears the opening state when the URL request fails', () => {
    const download = new Subject<CourseContentDownload>();
    service.getDownloadUrl.mockReturnValue(download);
    const popup = {
      opener: browserWindow,
      document: { title: '' },
      location: { replace: vi.fn() },
      close: vi.fn(),
    } as unknown as Window;
    vi.spyOn(browserWindow, 'open').mockReturnValue(popup);

    fixture.componentInstance.openFile(FILE_CONTENT);

    expect(fixture.componentInstance.openingContentId()).toBe(FILE_CONTENT.id);

    download.error(new Error('Storage unavailable'));

    expect(popup.close).toHaveBeenCalled();
    expect(fixture.componentInstance.openingContentId()).toBeNull();
    expect(fixture.componentInstance.fileOpenError()).toContain('No pudimos generar el acceso');
  });

  it('lists the resources as reading nodes, with their node actions, for whoever edits', () => {
    fixture.componentRef.setInput('editNodes', true);
    fixture.componentRef.setInput('sectionTitle', 'Unidad sin roadmap');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('app-section-resource-list')).toBeNull();
    expect(host.querySelector('app-roadmap-section-nodes .nodes-heading')?.textContent).toContain(
      'Nodos',
    );
    expect(fixture.componentInstance.resources()).toEqual([
      {
        id: FILE_CONTENT.id,
        title: FILE_CONTENT.title,
        kind: 'FILE',
        icon: 'pdf',
        detail: 'Archivo · 2 KB',
        url: null,
      },
    ]);
    expect(host.textContent).toContain('Guía.pdf');
    expect(host.textContent).toContain('Editar');
  });

  it('opens the challenge of a clicked node read-only, with a way back to the section', () => {
    fixture.componentRef.setInput('editNodes', true);
    fixture.componentRef.setInput('sectionTitle', 'Unidad sin roadmap');
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const nodes = fixture.debugElement.query(By.directive(RoadmapSectionNodesComponent))
      .componentInstance as RoadmapSectionNodesComponent;

    nodes.openChallenge.emit({ id: 'node-1', challengeId: 'challenge-1' } as Activity);

    expect(navigate).toHaveBeenCalledWith(['/challenges', 'challenge-1', 'view'], {
      queryParams: {
        origin: 'course',
        courseCohortId: 'cohort-1',
        sectionId: 'section-1',
        returnUrl: router.url,
      },
    });
  });

  it('keeps the plain resource list for whoever only reads the course', () => {
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('app-section-resource-list')).not.toBeNull();
    expect(host.querySelector('app-roadmap-section-nodes')).toBeNull();
  });

  it('opens the cohort roadmap for a read-only viewer so the unit challenges can be listed', () => {
    expect(TestBed.inject(RoadmapStore).courseCohortId()).toBe('cohort-1');
  });

  describe('line under a challenge of the unit', () => {
    const challenge = (overrides: Partial<Activity>): Activity =>
      ({
        id: 'node-1',
        name: 'Java 21',
        type: 'practical-challenge',
        challengeId: 'challenge-1',
        ...overrides,
      }) as Activity;

    it('names a practical challenge by its kind only', () => {
      expect(fixture.componentInstance.challengeDetails(challenge({}))).toBe('Desafío práctico');
    });

    it('names a theoretical challenge by its kind only', () => {
      const node = challenge({ type: 'theoretical-challenge' });

      expect(fixture.componentInstance.challengeDetails(node)).toBe('Desafío teórico');
    });

    it('leaves out the difficulty and the XP of the challenge', () => {
      const details = fixture.componentInstance.challengeDetails(
        challenge({ difficulty: 'MEDIUM' }),
      );

      expect(details).toBe('Desafío práctico');
      expect(details).not.toContain('XP');
      expect(details).not.toContain('MEDIUM');
      expect(details).not.toContain('·');
    });
  });

  it('does not reopen the cohort roadmap the page already opened', () => {
    const store = TestBed.inject(RoadmapStore);
    const open = vi.spyOn(store, 'open');

    store.ensureOpen('cohort-1');

    expect(open).not.toHaveBeenCalled();
  });
});
