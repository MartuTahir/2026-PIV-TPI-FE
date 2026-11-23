import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import {
  VpcrStudentDraft,
  saveVpcrStudentDraft,
  vpcrStudentDraftKey,
} from '../../data-access/review-challenge-drafts.store';
import { ReviewSubmissionService } from '../../data-access/review-submission.service';
import {
  VpcrReviewContentStudentResponse,
  VpcrReviewSubmissionResponse,
} from '../../data-access/review-challenge.models';
import { ReviewAttemptPageComponent } from './review-attempt-page.component';

function resourceOf<T>(
  value: T | undefined,
  error: unknown = undefined,
): {
  hasValue: () => boolean;
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  status: () => 'resolved' | 'error';
  reload: ReturnType<typeof vi.fn>;
} {
  const current = signal<T | undefined>(value);
  return {
    hasValue: (): boolean => current() !== undefined,
    value: current,
    isLoading: signal(false).asReadonly(),
    error: signal<unknown>(error).asReadonly(),
    status: (): 'resolved' | 'error' => (error === undefined ? 'resolved' : 'error'),
    reload: vi.fn(),
  };
}

const content: VpcrReviewContentStudentResponse = {
  contentVersionId: 'v1',
  title: 'Review',
  statement: 'Statement',
  language: 'JAVA',
  pullRequest: null,
  conventions: [],
  severityScale: ['MAJOR', 'MINOR'],
  limits: {
    maxComments: 10,
    maxBodyChars: 100,
    maxSuggestedFixChars: 100,
    maxSummaryChars: 100,
  },
  diff: {
    files: [
      {
        path: 'src/Main.java',
        status: 'MODIFIED',
        additions: 1,
        deletions: 1,
        hunks: [
          {
            oldStart: 1,
            oldCount: 1,
            newStart: 1,
            newCount: 1,
            lines: [
              {
                kind: 'DEL',
                oldLine: 1,
                newLine: null,
                content: 'old',
                noNewlineAtEndOfFile: false,
              },
              {
                kind: 'ADD',
                oldLine: null,
                newLine: 1,
                content: 'new',
                noNewlineAtEndOfFile: false,
              },
            ],
          },
        ],
      },
    ],
  },
};

const submission: VpcrReviewSubmissionResponse = {
  id: 's1',
  submissionId: 's1',
  attemptId: 'a1',
  summary: 'ok',
  decision: 'COMMENT_ONLY',
  submittedAt: '2026-01-01T00:00:00Z',
  status: 'SUBMITTED',
  comments: [],
};

describe('ReviewAttemptPageComponent', () => {
  let fixture: ComponentFixture<ReviewAttemptPageComponent>;
  let component: ReviewAttemptPageComponent;
  let service: {
    getReviewChallenge: ReturnType<typeof vi.fn>;
    getSubmission: ReturnType<typeof vi.fn>;
    submitReview: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    localStorage.clear();
    service = {
      getReviewChallenge: vi.fn(() => resourceOf(content)),
      getSubmission: vi.fn(() => resourceOf(undefined)),
      submitReview: vi.fn(() => of(submission)),
    };

    await TestBed.configureTestingModule({
      imports: [ReviewAttemptPageComponent],
      providers: [
        provideFakeI18n(),
        { provide: ReviewSubmissionService, useValue: service },
        { provide: Router, useValue: { navigate: vi.fn().mockResolvedValue(true) } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ attemptId: 'a1' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    })
      .overrideComponent(ReviewAttemptPageComponent, { set: { template: '' } })
      .compileComponents();

    fixture = TestBed.createComponent(ReviewAttemptPageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('attemptId', 'a1');
    fixture.detectChanges();
  });

  function call<T>(name: string, ...args: unknown[]): T {
    return (component as unknown as Record<string, (...values: unknown[]) => T>)[name](...args);
  }

  it('loads the pinned student content', () => {
    expect(component.content()?.title).toBe('Review');
    expect(component.limits().maxComments).toBe(10);
  });

  it('blocks a comment without a body', () => {
    component.filePath.set('src/Main.java');
    component.startLine.set('1');
    component.endLine.set('1');

    call('addComment');

    expect(component.comments()).toHaveLength(0);
    expect(component.commentProblems()).toContain('vpcr.validation.commentBodyRequired');
  });

  it('adds a FILE comment with the selected line and severity', () => {
    component.filePath.set('src/Main.java');
    component.side.set('NEW');
    component.startLine.set('1');
    component.endLine.set('1');
    component.severity.set('MAJOR');
    component.body.set('Body');

    call('addComment');

    expect(component.comments()).toHaveLength(1);
    expect(component.comments()[0]).toMatchObject({
      targetType: 'FILE',
      filePath: 'src/Main.java',
      side: 'NEW',
      startLine: 1,
      endLine: 1,
      body: 'Body',
    });
  });

  it('selects a line from the structured diff and keeps the side', () => {
    call('pickLine', {
      filePath: 'src/Main.java',
      kind: 'ADD',
      oldLine: null,
      newLine: 1,
    });

    expect(component.selection()).toEqual({
      filePath: 'src/Main.java',
      side: 'NEW',
      startLine: 1,
      endLine: 1,
    });
  });

  it('selects a deleted line on the OLD side', () => {
    call('pickLine', {
      filePath: 'src/Main.java',
      kind: 'DEL',
      oldLine: 1,
      newLine: null,
    });

    expect(component.selection()).toEqual({
      filePath: 'src/Main.java',
      side: 'OLD',
      startLine: 1,
      endLine: 1,
    });
    expect(component.side()).toBe('OLD');
  });

  it('adds a FILE comment anchored to the OLD side', () => {
    component.targetType.set('FILE');
    component.filePath.set('src/Main.java');
    component.side.set('OLD');
    component.startLine.set('1');
    component.endLine.set('1');
    component.body.set('Old side feedback');

    call('addComment');

    expect(component.comments()[0]).toMatchObject({
      targetType: 'FILE',
      side: 'OLD',
      startLine: 1,
      endLine: 1,
    });
  });

  it('adds a PR_MESSAGE comment without file fields', () => {
    component.targetType.set('PR_MESSAGE');
    component.prPart.set('TITLE');
    component.body.set('Title feedback');

    call('addComment');

    expect(component.comments()).toHaveLength(1);
    expect(component.comments()[0]).toMatchObject({
      targetType: 'PR_MESSAGE',
      prPart: 'TITLE',
      filePath: '',
    });
  });

  it('blocks a summary over the advertised limit', () => {
    component.comments.set([
      {
        targetType: 'FILE',
        filePath: 'src/Main.java',
        side: 'NEW',
        startLine: 1,
        endLine: 1,
        prPart: 'GENERAL',
        branchRole: null,
        severity: 'MAJOR',
        body: 'Body',
        suggestedFix: '',
      },
    ]);
    component.summary.set('x'.repeat(101));

    call('submit');

    expect(service.submitReview).not.toHaveBeenCalled();
    expect(component.submitProblems()).toContain('vpcr.validation.summaryLimit');
  });

  it('reopens an already submitted review read-only', () => {
    component.localSubmission.set(submission);

    expect(component.submittedReview()?.submissionId).toBe('s1');
  });
  it('sends nothing until the student picks a decision', () => {
    component.comments.set([
      {
        targetType: 'FILE',
        filePath: 'src/Main.java',
        side: 'NEW',
        startLine: 1,
        endLine: 1,
        prPart: 'GENERAL',
        branchRole: null,
        severity: 'MAJOR',
        body: 'Body',
        suggestedFix: '',
      },
    ]);

    expect(component.canSubmit()).toBe(false);

    call('submit');

    expect(service.submitReview).not.toHaveBeenCalled();
  });

  it('submits with an idempotency key and shows the stored review', () => {
    component.decision.set('COMMENT_ONLY');
    component.comments.set([
      {
        targetType: 'FILE',
        filePath: 'src/Main.java',
        side: 'NEW',
        startLine: 1,
        endLine: 1,
        prPart: 'GENERAL',
        branchRole: null,
        severity: 'MAJOR',
        body: 'Body',
        suggestedFix: '',
      },
    ]);

    call('submit');

    expect(service.submitReview).toHaveBeenCalledWith(
      'a1',
      expect.objectContaining({ decision: 'COMMENT_ONLY' }),
      expect.any(String),
    );
    expect(component.submittedReview()?.submissionId).toBe('s1');
  });

  it('restores a compatible local draft and keeps it available for autosave', () => {
    const draft: VpcrStudentDraft = {
      schemaVersion: 1,
      contentVersionId: 'v1',
      comments: [
        {
          targetType: 'FILE',
          filePath: 'src/Main.java',
          side: 'NEW',
          startLine: 1,
          endLine: 1,
          prPart: 'GENERAL',
          branchRole: null,
          severity: 'MAJOR',
          body: 'Review this change.',
          suggestedFix: '',
        },
      ],
      decision: 'REQUEST_CHANGES',
      summary: 'Please fix this.',
      activeFile: 'src/Main.java',
      updatedAt: '2026-11-16T00:00:00.000Z',
    };
    component.pendingLocalDraft.set(draft);

    call('restoreLocalDraft');

    expect(component.comments()).toEqual(draft.comments);
    expect(component.decision()).toBe('REQUEST_CHANGES');
    expect(component.summary()).toBe('Please fix this.');
    expect(component.pendingLocalDraft()).toBeNull();
  });

  it('restores a compatible local draft with an OLD-side comment', () => {
    const draft: VpcrStudentDraft = {
      schemaVersion: 1,
      contentVersionId: 'v1',
      comments: [
        {
          targetType: 'FILE',
          filePath: 'src/Main.java',
          side: 'OLD',
          startLine: 1,
          endLine: 1,
          prPart: 'GENERAL',
          branchRole: null,
          severity: 'MAJOR',
          body: 'Review the removed line.',
          suggestedFix: '',
        },
      ],
      decision: 'REQUEST_CHANGES',
      summary: 'Please review the removal.',
      activeFile: 'src/Main.java',
      updatedAt: '2026-11-16T00:00:00.000Z',
    };
    component.pendingLocalDraft.set(draft);

    call('restoreLocalDraft');

    expect(component.comments()[0].side).toBe('OLD');
    expect(component.comments()[0].body).toBe('Review the removed line.');
  });

  it('clears the attempt draft after a successful submission', () => {
    const key = vpcrStudentDraftKey('a1', 'v1');
    saveVpcrStudentDraft(key, {
      schemaVersion: 1,
      contentVersionId: 'v1',
      comments: [],
      decision: 'COMMENT_ONLY',
      summary: '',
      activeFile: 'src/Main.java',
      updatedAt: '2026-11-16T00:00:00.000Z',
    });
    component.decision.set('COMMENT_ONLY');
    component.comments.set([
      {
        targetType: 'FILE',
        filePath: 'src/Main.java',
        side: 'NEW',
        startLine: 1,
        endLine: 1,
        prPart: 'GENERAL',
        branchRole: null,
        severity: 'MAJOR',
        body: 'Body',
        suggestedFix: '',
      },
    ]);

    call('submit');

    expect(localStorage.getItem(key)).toBeNull();
  });
});
