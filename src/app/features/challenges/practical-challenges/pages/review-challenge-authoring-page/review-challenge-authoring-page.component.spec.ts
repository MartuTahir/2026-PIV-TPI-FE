import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import {
  VpcrAuthoringDraft,
  saveVpcrAuthoringDraft,
  vpcrAuthoringDraftKey,
} from '../../data-access/review-challenge-drafts.store';
import { ReviewChallengeAuthoringService } from '../../data-access/review-challenge-authoring.service';
import { VpcrReviewChallengeAuthoringResponse } from '../../data-access/review-challenge.models';
import { ReviewChallengeAuthoringPageComponent } from './review-challenge-authoring-page.component';

function resourceOf<T>(value: T | undefined): {
  hasValue: () => boolean;
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  reload: ReturnType<typeof vi.fn>;
  set: (value: T | undefined) => void;
} {
  const current = signal<T | undefined>(value);
  return {
    hasValue: (): boolean => current() !== undefined,
    value: current,
    isLoading: signal(false).asReadonly(),
    error: signal<unknown>(undefined).asReadonly(),
    reload: vi.fn(),
    set: current.set,
  };
}

describe('ReviewChallengeAuthoringPageComponent', () => {
  let fixture: ComponentFixture<ReviewChallengeAuthoringPageComponent>;
  let component: ReviewChallengeAuthoringPageComponent;
  let authoring: ReturnType<typeof resourceOf>;
  let status: ReturnType<typeof resourceOf>;
  let service: {
    getAuthoring: ReturnType<typeof vi.fn>;
    contentStatus: ReturnType<typeof vi.fn>;
    saveDraft: ReturnType<typeof vi.fn>;
    preview: ReturnType<typeof vi.fn>;
    markReady: ReturnType<typeof vi.fn>;
    anchorPreview: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    localStorage.clear();
    authoring = resourceOf<unknown>(undefined);
    status = resourceOf<unknown>(undefined);
    service = {
      getAuthoring: vi.fn(() => authoring),
      contentStatus: vi.fn(() => status),
      saveDraft: vi.fn(() =>
        of({ status: 'DRAFT', lockVersion: 4, versionNumber: 1, language: 'JAVA' }),
      ),
      preview: vi.fn(() =>
        of({
          files: [
            {
              path: 'src/Main.java',
              status: 'MODIFIED' as const,
              additions: 1,
              deletions: 1,
              hunks: [],
            },
          ],
          warnings: [],
          diffHash: 'd',
        }),
      ),
      markReady: vi.fn(() =>
        of({ status: 'READY', lockVersion: 5, versionNumber: 1, language: 'JAVA' }),
      ),
      anchorPreview: vi.fn(() =>
        of({ diffHash: 'd', fingerprint: 'f', valid: true, problems: [] }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [ReviewChallengeAuthoringPageComponent],
      providers: [
        provideFakeI18n(),
        { provide: ReviewChallengeAuthoringService, useValue: service },
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
        {
          provide: Router,
          useValue: {
            navigateByUrl: vi.fn().mockResolvedValue(true),
            currentNavigation: (): null => null,
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ challengeId: 'challenge-1' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    })
      .overrideComponent(ReviewChallengeAuthoringPageComponent, { set: { template: '' } })
      .compileComponents();

    fixture = TestBed.createComponent(ReviewChallengeAuthoringPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function call<T>(name: string, ...args: unknown[]): T {
    return (component as unknown as Record<string, (...values: unknown[]) => T>)[name](...args);
  }

  it('loads the initial example without saving or publishing it', () => {
    call('loadExample');

    expect(component.title()).toContain('Revisión');
    expect(component.files().map(file => file.path)).toEqual([
      'src/main/java/com/example/discounts/DiscountService.java',
      'src/main/java/com/example/discounts/DiscountPolicy.java',
      'src/test/java/com/example/discounts/DiscountServiceTest.java',
    ]);
    expect(component.findings()).toHaveLength(2);
    expect(component.findings().map(finding => finding.filePath)).toEqual([
      'src/main/java/com/example/discounts/DiscountPolicy.java',
      'src/test/java/com/example/discounts/DiscountServiceTest.java',
    ]);
    expect(service.saveDraft).not.toHaveBeenCalled();
    expect(service.markReady).not.toHaveBeenCalled();
  });

  it('loads a language-matched example and keeps findings attached to its files', () => {
    const examples = [
      ['JAVASCRIPT', '.js'],
      ['TYPESCRIPT', '.ts'],
      ['CSHARP', '.cs'],
    ] as const;

    for (const [language, extension] of examples) {
      call('setLanguage', language);
      call('loadExample');

      expect(component.language()).toBe(language);
      expect(component.files().every(file => file.path.endsWith(extension))).toBe(true);
      expect(
        component
          .findings()
          .every(finding => component.files().some(file => file.path === finding.filePath)),
      ).toBe(true);
    }
  });

  it('blocks authoring for an unknown server language until a supported one is selected', () => {
    const response: VpcrReviewChallengeAuthoringResponse = {
      title: null,
      statement: null,
      language: 'PYTHON',
      contentLanguage: 'en',
      pullRequest: null,
      conventions: [],
      files: [],
      evaluationConfigRef: null,
      contentVersionId: null,
      versionNumber: 1,
      lockVersion: 1,
      status: 'DRAFT',
      contentHash: null,
      diffHash: null,
      problems: [],
      warnings: [],
      expectedFindings: [],
    };
    authoring.set(response);
    fixture.detectChanges();

    expect(component.unsupportedLanguage()).toBe('PYTHON');
    expect(component.canWrite()).toBe(false);

    call('setLanguage', 'JAVA');

    expect(component.unsupportedLanguage()).toBeNull();
    expect(component.canWrite()).toBe(true);
  });

  it('holds navigation while the draft has unsaved changes', () => {
    call('loadExample');

    expect(component.canLeave('/courses')).toBe(false);
    expect(component.pendingLeave()).not.toBeNull();
    component.cancelLeave();
    expect(component.pendingLeave()).toBeNull();
  });
  it('saves a draft with the last read lock version', () => {
    call('setLanguage', 'TYPESCRIPT');
    component.title.set('Review');
    component.files.set([{ path: 'src/Main.ts', originalContent: 'old', modifiedContent: 'new' }]);
    component.lockVersion.set(3);
    service.saveDraft.mockReturnValue(
      of({ status: 'DRAFT', lockVersion: 4, versionNumber: 1, language: 'TYPESCRIPT' }),
    );

    call('saveDraft');

    expect(service.saveDraft).toHaveBeenCalledWith(
      'challenge-1',
      expect.objectContaining({
        language: 'TYPESCRIPT',
        lockVersion: 3,
        files: component.files(),
      }),
    );
    expect(component.language()).toBe('TYPESCRIPT');
    expect(component.lockVersion()).toBe(4);
  });

  it('blocks READY without a current preview and a valid finding', () => {
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);

    call('markReady');

    expect(service.markReady).not.toHaveBeenCalled();
    expect(component.problemKeys()).toEqual(
      expect.arrayContaining([
        'vpcr.validation.previewRequired',
        'vpcr.validation.findingRequired',
      ]),
    );
  });

  it('requests a preview for valid changed files', () => {
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);

    call('preview');

    expect(service.preview).toHaveBeenCalledWith(
      'challenge-1',
      expect.objectContaining({ files: component.files() }),
    );
    expect(component.hasCurrentPreview()).toBe(true);
  });

  it('marks the preview stale after an edit', () => {
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);
    call('preview');
    component.title.set('Changed');
    call('touch');

    expect(component.previewStale()).toBe(true);
    expect(component.hasCurrentPreview()).toBe(false);
  });

  it('publishes a previewed draft with a valid anchored finding', () => {
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);
    call('preview');
    component.findings.set([
      {
        id: 'f1',
        title: 'Finding',
        severity: 'MAJOR',
        filePath: 'src/Main.java',
        explanation: '',
        anchors: [
          {
            side: 'NEW',
            startLine: 1,
            endLine: 1,
            diffHash: 'd',
            fingerprint: 'f',
          },
        ],
      },
    ]);

    call('markReady');

    expect(service.markReady).toHaveBeenCalledWith('challenge-1');
  });

  it('keeps the local draft and explains a lock conflict', () => {
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);
    service.saveDraft.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    call('saveDraft');

    expect(component.message()).toBe('vpcr.errors.conflict');
    expect(component.files()).toHaveLength(1);
    expect(authoring.reload).toHaveBeenCalled();
  });

  it('restores local authoring data without replacing the server lock version', () => {
    const draft: VpcrAuthoringDraft = {
      schemaVersion: 1,
      contentVersionId: null,
      title: 'Recovered title',
      statement: 'Recovered statement',
      language: 'TYPESCRIPT',
      contentLanguage: 'en',
      evaluationConfigRef: '',
      conventionsText: '',
      prNumber: '',
      prTitle: '',
      prDescription: '',
      prAuthor: '',
      prState: 'OPEN',
      headBranch: '',
      baseBranch: '',
      files: [{ path: 'src/Main.ts', originalContent: 'old', modifiedContent: 'new' }],
      findings: [],
      activeFile: 'src/Main.ts',
      activeFindingId: '',
      anchorSide: 'NEW',
      anchorSelection: null,
      updatedAt: '2026-11-16T00:00:00.000Z',
    };
    component.lockVersion.set(7);
    component.pendingLocalDraft.set(draft);

    call('restoreLocalDraft');

    expect(component.title()).toBe('Recovered title');
    expect(component.language()).toBe('TYPESCRIPT');
    expect(component.files()).toEqual(draft.files);
    expect(component.lockVersion()).toBe(7);
    expect(component.dirty()).toBe(true);
    expect(component.pendingLocalDraft()).toBeNull();

    component.pendingLocalDraft.set({ ...draft, language: undefined });
    call('restoreLocalDraft');

    expect(component.language()).toBe('JAVA');
  });

  it('clears the local authoring draft after a successful server save', () => {
    const key = vpcrAuthoringDraftKey('challenge-1', null);
    const draft: VpcrAuthoringDraft = {
      schemaVersion: 1,
      contentVersionId: null,
      title: '',
      statement: '',
      language: 'JAVA',
      contentLanguage: 'es',
      evaluationConfigRef: '',
      conventionsText: '',
      prNumber: '',
      prTitle: '',
      prDescription: '',
      prAuthor: '',
      prState: 'OPEN',
      headBranch: '',
      baseBranch: '',
      files: [{ path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' }],
      findings: [],
      activeFile: '',
      activeFindingId: '',
      anchorSide: 'NEW',
      anchorSelection: null,
      updatedAt: '2026-11-16T00:00:00.000Z',
    };
    saveVpcrAuthoringDraft(key, draft);
    component.files.set(draft.files);
    component.title.set('Saved title');

    call('saveDraft');

    expect(localStorage.getItem(key)).toBeNull();
  });
  it('adds an anchor returned by the anchor preview', () => {
    component.files.set([
      { path: 'src/Main.java', originalContent: 'old', modifiedContent: 'new' },
    ]);
    component.findings.set([
      {
        id: 'f1',
        title: 'Finding',
        severity: 'MAJOR',
        filePath: 'src/Main.java',
        explanation: '',
        anchors: [],
      },
    ]);
    component.anchorFindingId.set('f1');
    component.anchorSelection.set({
      filePath: 'src/Main.java',
      side: 'NEW',
      startLine: 1,
      endLine: 1,
    });

    call('attachAnchor');

    expect(service.anchorPreview).toHaveBeenCalled();
    expect(component.findings()[0].anchors).toHaveLength(1);
    expect(component.findings()[0].anchors[0].fingerprint).toBe('f');
  });
});
