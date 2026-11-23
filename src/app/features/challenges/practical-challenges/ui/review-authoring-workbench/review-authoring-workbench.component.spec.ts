import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ReviewChallengeAuthoringService } from '../../data-access/review-challenge-authoring.service';
import { VpcrReviewChallengeAuthoringResponse } from '../../data-access/review-challenge.models';
import { ReviewAuthoringWorkbenchComponent } from './review-authoring-workbench.component';

const localStorageMock = {
  getItem: vi.fn((): string | null => null),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
};
/** The real storage, so the mock cannot outlive this file and starve the specs that follow. */
const realLocalStorage = window.localStorage;

beforeEach(() => {
  Object.defineProperty(window, 'localStorage', { value: localStorageMock, writable: true });
});

afterEach(() => {
  Object.defineProperty(window, 'localStorage', { value: realLocalStorage, writable: true });
});

function resourceOf<T>(value: T | undefined, error?: unknown): unknown {
  return {
    hasValue: () => value !== undefined,
    value: () => value,
    isLoading: () => false,
    error: () => error,
    status: () => (error === undefined ? 'resolved' : 'error'),
    reload: vi.fn(),
  };
}

function responseOf(
  status: 'DRAFT' | 'READY',
  lockVersion = 4,
): VpcrReviewChallengeAuthoringResponse {
  return {
    title: 'Review',
    statement: 'Find the bug',
    language: 'JAVA',
    pullRequest: null,
    conventions: [],
    files: [],
    contentVersionId: 'v-1',
    versionNumber: 1,
    lockVersion,
    status,
    contentHash: null,
    diffHash: null,
    problems: [],
    warnings: [],
    expectedFindings: [],
  };
}

describe('ReviewAuthoringWorkbenchComponent', () => {
  let fixture: ComponentFixture<ReviewAuthoringWorkbenchComponent>;
  let component: ReviewAuthoringWorkbenchComponent;
  let service: {
    getAuthoring: ReturnType<typeof vi.fn>;
    contentStatus: ReturnType<typeof vi.fn>;
    saveDraft: ReturnType<typeof vi.fn>;
    preview: ReturnType<typeof vi.fn>;
    markReady: ReturnType<typeof vi.fn>;
    anchorPreview: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    localStorageMock.getItem.mockReturnValue(null);
    service = {
      getAuthoring: vi.fn(() => resourceOf(undefined, new HttpErrorResponse({ status: 404 }))),
      contentStatus: vi.fn(() => resourceOf(undefined)),
      saveDraft: vi.fn(() => of(responseOf('DRAFT'))),
      preview: vi.fn(() =>
        of({
          files: [
            {
              path: 'src/main/java/DiscountPolicy.java',
              status: 'ADDED',
              additions: 1,
              deletions: 0,
              hunks: [
                {
                  oldStart: 0,
                  oldCount: 0,
                  newStart: 1,
                  newCount: 1,
                  lines: [
                    {
                      kind: 'ADD',
                      oldLine: null,
                      newLine: 1,
                      content: 'class DiscountPolicy {}',
                      noNewlineAtEndOfFile: false,
                    },
                  ],
                },
              ],
            },
          ],
          warnings: [],
          diffHash: 'diff-1',
        }),
      ),
      markReady: vi.fn(() => of(responseOf('READY', 5))),
      anchorPreview: vi.fn(() =>
        of({ diffHash: 'diff-1', fingerprint: 'fp-1', valid: true, problems: [] }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [ReviewAuthoringWorkbenchComponent],
      providers: [
        provideSpanishI18n(),
        { provide: ReviewChallengeAuthoringService, useValue: service },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReviewAuthoringWorkbenchComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.detectChanges();
  });

  function call<T>(name: string, ...args: unknown[]): T {
    return (component as unknown as Record<string, (...values: unknown[]) => T>)[name](...args);
  }

  it('receives the challenge id via input', () => {
    expect(component.challengeId()).toBe('challenge-1');
  });

  it('loads the example into the form', () => {
    call<void>('loadExample');

    expect(component.title()).toBe('Revisión de código: descuentos');
    expect(component.prTitle()).toBe('Aplicar descuentos a los totales');
    expect(component.files()).toHaveLength(3);
    expect(component.findings()).toHaveLength(2);
  });

  it('treats a 404 authoring read as an editable empty state', () => {
    expect(component.missingContent()).toBe(true);
    expect(component.loadError()).toBeNull();
    expect(component.canWrite()).toBe(true);
  });

  it('restores a local draft while the backend has no content', () => {
    const draft = {
      schemaVersion: 1,
      contentVersionId: null,
      language: 'JAVA',
      title: 'Saved locally',
      statement: 'Local draft',
      conventionsText: '',
      prNumber: '1',
      prTitle: 'PR',
      prDescription: 'Description',
      prAuthor: 'author',
      prState: 'OPEN',
      headBranch: 'feature/a',
      baseBranch: 'main',
      files: [
        {
          path: 'src/Main.java',
          originalContent: 'old',
          modifiedContent: 'new',
        },
      ],
      findings: [],
      activeFile: 'src/Main.java',
      activeFindingId: '',
      anchorSide: 'NEW',
      anchorSelection: null,
      updatedAt: '2026-11-18T00:00:00.000Z',
    };
    localStorageMock.getItem.mockReturnValueOnce(JSON.stringify(draft));

    const emptyFixture = TestBed.createComponent(ReviewAuthoringWorkbenchComponent);
    emptyFixture.componentRef.setInput('challengeId', 'challenge-1');
    emptyFixture.detectChanges();

    const emptyComponent = emptyFixture.componentInstance;
    expect(emptyComponent.missingContent()).toBe(true);
    expect(emptyComponent.canWrite()).toBe(true);
    expect(emptyComponent.pendingLocalDraft()?.title).toBe('Saved locally');
  });

  it('lists the files of the working draft before the first save', () => {
    call<void>('loadExample');

    expect(component.fileOptions().map(option => option.value)).toEqual(
      component.files().map(file => file.path),
    );
  });

  it('enables language selection while writing is allowed', () => {
    call<void>('loadExample');

    expect(component.canWrite()).toBe(true);
    expect(component.unsupportedLanguage()).toBeNull();
    expect(call<boolean>('canSelectLanguage')).toBe(true);
  });

  it('stores the structured preview and marks it current', () => {
    call<void>('loadExample');
    call<void>('preview');

    expect(service.preview).toHaveBeenCalledWith('challenge-1', expect.anything());
    expect(component.previewFiles()).toHaveLength(1);
    expect(component.previewWarnings()).toHaveLength(0);
    expect(component.hasCurrentPreview()).toBe(true);
    expect(component.previewStale()).toBe(false);
  });

  it('invalidates the preview when the draft changes', () => {
    call<void>('loadExample');
    call<void>('preview');
    call<void>('setTitle', 'Another review');

    expect(component.previewStale()).toBe(true);
    expect(component.hasCurrentPreview()).toBe(false);
  });

  it('generates the preview from the button of the header', () => {
    call<void>('loadExample');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const button = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(element =>
      element.textContent?.includes('Vista previa del diff'),
    );
    expect(button).toBeDefined();

    button?.click();
    fixture.detectChanges();

    expect(service.preview).toHaveBeenCalledWith('challenge-1', expect.anything());
    expect(component.hasCurrentPreview()).toBe(true);
    expect(root.querySelector('app-vpcr-diff-viewer')).not.toBeNull();
  });

  it('blocks READY without a current preview and a valid finding', () => {
    call<void>('loadExample');
    call<void>('markReady');

    expect(component.problemKeys()).toContain('vpcr.validation.previewRequired');
    expect(component.problemKeys()).toContain('vpcr.validation.findingRequired');
    expect(service.markReady).not.toHaveBeenCalled();
  });

  it('blocks READY without the title and the statement the service requires', () => {
    call<void>('loadExample');
    call<void>('setTitle', '   ');
    call<void>('setStatement', '');
    call<void>('markReady');

    expect(component.problemKeys()).toContain('vpcr.validation.titleRequired');
    expect(component.problemKeys()).toContain('vpcr.validation.statementRequired');
    expect(service.markReady).not.toHaveBeenCalled();
  });

  it('reloads the authoring aggregate after publishing, so the header leaves DRAFT', () => {
    call<void>('loadExample');
    call<void>('preview');
    component.anchorFindingId.set(component.findings()[0].id);
    call<void>('pickLine', {
      filePath: component.findings()[0].filePath,
      kind: 'ADD',
      oldLine: null,
      newLine: 1,
    });
    call<void>('attachAnchor');
    component.anchorFindingId.set(component.findings()[1].id);
    call<void>('pickLine', {
      filePath: component.findings()[1].filePath,
      kind: 'ADD',
      oldLine: null,
      newLine: 1,
    });
    call<void>('attachAnchor');
    call<void>('markReady');

    expect(service.markReady).toHaveBeenCalledTimes(1);
    expect(component.authoring.reload).toHaveBeenCalledTimes(1);
  });

  it('keeps a local draft only for what the author changed', () => {
    vi.useFakeTimers();
    try {
      fixture.detectChanges();
      vi.advanceTimersByTime(2000);
      // The state as it arrived is not an edit: writing it would offer a draft to restore on
      // the next visit for work that never happened.
      expect(localStorageMock.setItem).not.toHaveBeenCalled();

      call<void>('loadExample');
      vi.advanceTimersByTime(2000);
      expect(localStorageMock.setItem).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('saves an unsaved first draft before publishing it READY', () => {
    const order: string[] = [];
    service.saveDraft.mockImplementation(() => {
      order.push('save');
      return of(responseOf('DRAFT'));
    });
    service.markReady.mockImplementation(() => {
      order.push('ready');
      return of(responseOf('READY', 5));
    });

    call<void>('loadExample');
    call<void>('preview');
    component.anchorFindingId.set(component.findings()[0].id);
    call<void>('pickLine', {
      filePath: component.findings()[0].filePath,
      kind: 'ADD',
      oldLine: null,
      newLine: 1,
    });
    call<void>('attachAnchor');
    // The service validates every finding, not only the first one: the second example finding
    // needs its anchor too before the publication is accepted.
    component.anchorFindingId.set(component.findings()[1].id);
    call<void>('pickLine', {
      filePath: component.findings()[1].filePath,
      kind: 'ADD',
      oldLine: null,
      newLine: 1,
    });
    call<void>('attachAnchor');
    call<void>('markReady');

    expect(order).toEqual(['save', 'ready']);
    expect(component.hasCurrentPreview()).toBe(true);
  });

  it('accepts anchors on both sides of the current preview', () => {
    call<void>('loadExample');
    call<void>('preview');
    component.anchorFindingId.set(component.findings()[0].id);

    call<void>('setAnchorSide', 'OLD');
    call<void>('pickLine', {
      filePath: component.findings()[0].filePath,
      kind: 'DEL',
      oldLine: 1,
      newLine: null,
    });
    call<void>('attachAnchor');

    expect(service.anchorPreview).toHaveBeenCalledWith(
      'challenge-1',
      expect.objectContaining({
        anchor: {
          filePath: component.findings()[0].filePath,
          side: 'OLD',
          startLine: 1,
          endLine: 1,
        },
      }),
    );
    const anchors = component.findings()[0].anchors;
    expect(anchors).toHaveLength(1);
    expect(anchors[0]).toMatchObject({
      side: 'OLD',
      startLine: 1,
      endLine: 1,
      diffHash: 'diff-1',
      fingerprint: 'fp-1',
    });
  });
});
