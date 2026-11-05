import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { GenericButton, GenericButtonStyle, GenericCard, GenericCallout, GenericSelect, GenericSpinner, GenericTextarea, GenericTitle, GenericBadge } from '@2026-p4-fe/ui';

import { VpcrCommentDraft, VpcrReviewContentStudentResponse, VpcrReviewSubmissionResponse } from '../../data-access';
import { VpcrStudentService } from '../../data-access/vpcr-student.service';
import { VirtualPeerReviewAttemptComponent } from './virtual-peer-review-attempt.component';
import { Component, input } from '@angular/core';

@Component({ selector: 'app-vpcr-diff-viewer', template: '<div>diff viewer</div>' })
class DiffViewerStubComponent {
  readonly files = input<unknown[]>([]);
  readonly comments = input<unknown[]>([]);
}

@Component({ selector: 'app-vpcr-comment-editor', template: '<div>comment editor</div>' })
class CommentEditorStubComponent {
  readonly filePath = input.required<string>();
  readonly startLine = input.required<number>();
  readonly endLine = input.required<number>();
  readonly side = input<string>('NEW');
  readonly severities = input<unknown[]>([]);
}

@Component({ selector: 'app-vpcr-submission-modal', template: '<div>submission modal</div>' })
class SubmissionModalStubComponent {
  readonly draftComments = input<unknown[]>([]);
  readonly severities = input<unknown[]>([]);
}

describe('VirtualPeerReviewAttemptComponent', () => {
  let fixture: ComponentFixture<VirtualPeerReviewAttemptComponent>;
  let component: VirtualPeerReviewAttemptComponent;
  let studentService: { getReviewChallenge: ReturnType<typeof vi.fn>; getSubmission: ReturnType<typeof vi.fn>; submitReview: ReturnType<typeof vi.fn> };
  let router: { navigate: ReturnType<typeof vi.fn> };

  const attemptId = 'attempt-1';

  const contentResponse: VpcrReviewContentStudentResponse = {
    contentVersionId: 'v-1',
    title: 'Review Challenge',
    statement: 'Review this code',
    language: 'JAVA',
    contentLanguage: 'es',
    pullRequest: {
      number: 1,
      title: 'Fix bug',
      description: 'Fix null pointer',
      author: 'prof-1',
      state: 'OPEN',
      headBranch: 'fix/bug',
      baseBranch: 'main',
    },
    conventions: ['Use clear names'],
    severityScale: ['BLOCKER', 'MAJOR', 'MINOR', 'SUGGESTION'],
    limits: {
      maxComments: 10,
      maxBodyChars: 1000,
      maxSuggestedFixChars: 500,
      maxSummaryChars: 500,
    },
    diff: {
      files: [
        {
          path: 'src/Main.java',
          status: 'MODIFIED',
          additions: 5,
          deletions: 3,
          hunks: [],
        },
      ],
    },
  };

  const submissionResponse: VpcrReviewSubmissionResponse = {
    id: 'sub-1',
    submissionId: 'sub-1',
    attemptId,
    summary: 'Todo bien',
    decision: 'APPROVE',
    submittedAt: '2026-01-01T10:00:00Z',
    status: 'SUBMITTED',
    comments: [],
  };

  beforeEach(() => {
    studentService = {
      getReviewChallenge: vi.fn(),
      getSubmission: vi.fn(),
      submitReview: vi.fn(),
    };
    router = {
      navigate: vi.fn().mockResolvedValue(true),
    };

    TestBed.configureTestingModule({
      imports: [
        CommonModule,
        FormsModule,
        GenericButton,
        GenericButtonStyle,
        GenericCard,
        GenericCallout,
        GenericSelect,
        GenericSpinner,
        GenericTextarea,
        GenericTitle,
        GenericBadge,
        DiffViewerStubComponent,
        CommentEditorStubComponent,
        SubmissionModalStubComponent,
      ],
      providers: [
        provideSpanishI18n(),
        { provide: VpcrStudentService, useValue: studentService },
        { provide: Router, useValue: router },
      ],
    });
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(VirtualPeerReviewAttemptComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('attemptId', attemptId);
    studentService.getReviewChallenge.mockReturnValue(undefined);
    studentService.getSubmission.mockReturnValue(undefined);
    studentService.submitReview.mockReturnValue(undefined);
  });

  it('should load review content when attemptId input changes', () => {
    studentService.getReviewChallenge.mockReturnValue(of(contentResponse));

    fixture.detectChanges();

    expect(studentService.getReviewChallenge).toHaveBeenCalledWith(attemptId);
    expect(component.content()).toEqual(contentResponse);
  });

  it('should load submission when attemptId input changes', () => {
    studentService.getSubmission.mockReturnValue(of(submissionResponse));

    fixture.detectChanges();

    expect(studentService.getSubmission).toHaveBeenCalledWith(attemptId);
    expect(component.submission()).toEqual(submissionResponse);
  });

  it('should show success callout when submission already exists', () => {
    studentService.getSubmission.mockReturnValue(of(submissionResponse));

    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const successCallout = nativeElement.querySelector('.generic-callout');
    expect(successCallout).toBeTruthy();
    expect(successCallout?.textContent).toContain('Review submitted');
  });

  it('should show submit button when no submission exists', () => {
    studentService.getReviewChallenge.mockReturnValue(of(contentResponse));
    studentService.getSubmission.mockReturnValue(of(undefined));

    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const submitButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    expect(submitButton).toBeTruthy();
    expect(submitButton?.textContent).toContain('Submit review');
  });

  it('should open submission modal when submit button is clicked', () => {
    studentService.getReviewChallenge.mockReturnValue(of(contentResponse));
    studentService.getSubmission.mockReturnValue(of(undefined));

    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const submitButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    submitButton?.click();

    const modal = nativeElement.querySelector('app-vpcr-submission-modal');
    expect(modal).toBeTruthy();
  });

  it('should submit review when modal confirms', () => {
    studentService.getReviewChallenge.mockReturnValue(of(contentResponse));
    studentService.getSubmission.mockReturnValue(of(undefined));
    studentService.submitReview.mockReturnValue(of(submissionResponse));

    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const submitButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    submitButton?.click();

    const modal = nativeElement.querySelector('app-vpcr-submission-modal') as unknown as HTMLElement;
    modal.dispatchEvent(new CustomEvent('submitted', {
      detail: { summary: 'Todo bien', decision: 'APPROVE' },
      bubbles: true,
    }));

    expect(studentService.submitReview).toHaveBeenCalledWith(
      attemptId,
      expect.objectContaining({ summary: 'Todo bien', decision: 'APPROVE' }),
      undefined,
    );
  });

  it('should show error when submission fails', () => {
    studentService.getReviewChallenge.mockReturnValue(of(contentResponse));
    studentService.getSubmission.mockReturnValue(of(undefined));
    studentService.submitReview.mockReturnValue(throwError(() => new Error('Submission failed')));

    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const submitButton = nativeElement.querySelector<HTMLButtonElement>('button[variant="primary"]')!;
    submitButton?.click();

    const modal = nativeElement.querySelector('app-vpcr-submission-modal') as unknown as HTMLElement;
    modal.dispatchEvent(new CustomEvent('submitted', {
      detail: { summary: 'Todo bien', decision: 'APPROVE' },
      bubbles: true,
    }));

    fixture.detectChanges();

    const errorCallout = nativeElement.querySelector('.generic-callout[tone="danger"]');
    expect(errorCallout).toBeTruthy();
  });

  it('should add comment when line is selected', () => {
    studentService.getReviewChallenge.mockReturnValue(of(contentResponse));

    fixture.detectChanges();

    component.onLineSelected({ filePath: 'src/Main.java', lineNumber: 10, side: 'NEW' });

    expect(component.selectedFilePath()).toBe('src/Main.java');
    expect(component.selectedStartLine()).toBe(10);
    expect(component.selectedEndLine()).toBe(10);
    expect(component.selectedSide()).toBe('NEW');
    expect(component.showCommentEditor()).toBeTrue();
  });

  it('should save comment when comment editor confirms', () => {
    studentService.getReviewChallenge.mockReturnValue(of(contentResponse));

    fixture.detectChanges();

    const comment: VpcrCommentDraft = {
      filePath: 'src/Main.java',
      targetType: 'FILE',
      startLine: 10,
      endLine: 10,
      side: 'NEW',
      prPart: null,
      branchRole: null,
      severity: 'MINOR',
      body: 'Bug found',
      suggestedFix: null,
    };

    component.onCommentSaved(comment);

    expect(component.draftComments().length).toBe(1);
    expect(component.draftComments()[0].body).toBe('Bug found');
  });

  it('should remove comment when remove button is clicked', () => {
    studentService.getReviewChallenge.mockReturnValue(of(contentResponse));

    fixture.detectChanges();

    component.draftComments.set([
      { filePath: 'src/Main.java', targetType: 'FILE', startLine: 1, endLine: 1, side: 'NEW', prPart: null, branchRole: null, severity: 'MINOR', body: 'Comment 1', suggestedFix: null },
      { filePath: 'src/Main.java', targetType: 'FILE', startLine: 2, endLine: 2, side: 'NEW', prPart: null, branchRole: null, severity: 'MAJOR', body: 'Comment 2', suggestedFix: null },
    ]);

    component.removeComment(0);

    expect(component.draftComments().length).toBe(1);
    expect(component.draftComments()[0].body).toBe('Comment 2');
  });

  it('should show loading state while content is loading', () => {
    studentService.getReviewChallenge.mockReturnValue(of(contentResponse));

    fixture.detectChanges();

    const nativeElement = fixture.nativeElement as HTMLElement;
    const loadingState = nativeElement.querySelector('.loading-state');
    expect(loadingState).toBeDefined();
  });
});
