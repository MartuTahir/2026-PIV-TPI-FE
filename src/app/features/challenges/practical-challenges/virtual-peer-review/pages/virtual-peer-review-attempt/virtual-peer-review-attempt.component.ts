import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';

import { TPipe } from '../../../../../core/i18n';
import { I18nPort } from '../../../../../core/i18n';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericCallout,
  GenericTitle,
  GenericSpinner,
  GenericBadge,
} from '@2026-p4-fe/ui';

import {
  VpcrReviewSubmissionRequest,
  VpcrDecision,
  VpcrCommentDraft,
  VpcrSide,
} from '../../data-access';

import { VpcrStudentService } from '../../data-access/vpcr-student.service';
import { VpcrDiffViewerComponent } from '../../ui/vpcr-diff-viewer/vpcr-diff-viewer.component';
import { VpcrCommentEditorComponent } from '../../ui/vpcr-comment-editor/vpcr-comment-editor.component';
import { VpcrSubmissionModalComponent } from '../../ui/vpcr-submission-modal/vpcr-submission-modal.component';

@Component({
  selector: 'app-virtual-peer-review-attempt',
  standalone: true,
    imports: [
    CommonModule,
    TPipe,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericCallout,
    GenericTitle,
    GenericSpinner,
    GenericBadge,
    VpcrDiffViewerComponent,
    VpcrCommentEditorComponent,
    VpcrSubmissionModalComponent,
  ],
  template: `
    <div class="vpcr-attempt">
      <!-- Loading state -->
      @if (contentResource.isLoading()) {
        <div class="loading-state">
          <generic-spinner size="lg" />
          <p>{{ 'vpcr.loadingContent' | t }}</p>
        </div>
      }

      <!-- Error state -->
      @if (contentResource.error()) {
        <generic-callout tone="danger">
          <h3>{{ 'vpcr.errorLoadingTitle' | t }}</h3>
          <p>{{ contentResource.error()?.message || ('vpcr.errorLoadingMessage' | t) }}</p>
          <generic-button variant="primary" size="sm" (click)="reload()">
            {{ 'common.retry' | t }}
          </generic-button>
        </generic-callout>
      }

      <!-- Content loaded -->
      @if (content()) {
        <div class="attempt-container">
          <!-- Header -->
          <header class="attempt-header">
            <div class="header-content">
              <generic-title [level]="2">{{ content()?.title || ('vpcr.untitled' | t) }}</generic-title>
              
              @if (content()?.language) {
                <generic-badge variant="secondary">{{ content()!.language }}</generic-badge>
              }
            </div>
            
            <div class="header-actions">
              @if (submission()) {
                <generic-callout tone="success">
                  <p>{{ 'vpcr.submissionAlreadySubmitted' | t }}</p>
                  <p class="submission-date">{{ formatDate(submission()!.submittedAt) }}</p>
                </generic-callout>
              } @else {
                <generic-button
                  variant="primary"
                  size="md"
                  [disabled]="!canSubmit()"
                  (click)="openSubmissionModal()"
                >
                  {{ 'vpcr.submitReview' | t }}
                </generic-button>
              }
            </div>
          </header>

          <!-- Statement -->
          @if (content()?.statement) {
            <section class="statement-section">
              <generic-card>
                <h3>{{ 'vpcr.statement' | t }}</h3>
                <p class="statement-content">{{ content()?.statement }}</p>
              </generic-card>
            </section>
          }

          <!-- Pull Request Info -->
          @if (content()?.pullRequest) {
            <section class="pr-section">
              <generic-card>
                <h3>{{ 'vpcr.pullRequest' | t }}</h3>
                <div class="pr-info">
                  @if (content()?.pullRequest.title) {
                    <p><strong>{{ 'vpcr.prTitle' | t }}:</strong> {{ content()?.pullRequest.title }}</p>
                  }
                  @if (content()?.pullRequest.description) {
                    <p><strong>{{ 'vpcr.prDescription' | t }}:</strong> {{ content()?.pullRequest.description }}</p>
                  }
                  @if (content()?.pullRequest.author) {
                    <p><strong>{{ 'vpcr.prAuthor' | t }}:</strong> {{ content()?.pullRequest.author }}</p>
                  }
                  @if (content()?.pullRequest.headBranch) {
                    <p><strong>{{ 'vpcr.headBranch' | t }}:</strong> {{ content()?.pullRequest.headBranch }}</p>
                  }
                  @if (content()?.pullRequest.baseBranch) {
                    <p><strong>{{ 'vpcr.baseBranch' | t }}:</strong> {{ content()?.pullRequest.baseBranch }}</p>
                  }
                </div>
              </generic-card>
            </section>
          }

          <!-- Conventions -->
          @if (content()?.conventions?.length) {
            <section class="conventions-section">
              <generic-card>
                <h3>{{ 'vpcr.conventions' | t }}</h3>
                <ul class="conventions-list">
                  @for (convention of content()!.conventions; track convention) {
                    <li>{{ convention }}</li>
                  }
                </ul>
              </generic-card>
            </section>
          }

          <!-- Diff Viewer with Comment Editor -->
          @if (content()?.diff?.files?.length) {
            <section class="diff-section">
              <generic-card>
                <h3>{{ 'vpcr.codeChanges' | t }}</h3>
                <app-vpcr-diff-viewer
                  [files]="content()!.diff.files"
                  [comments]="submission()?.comments || []"
                  (commentSelected)="onCommentSelected($event)"
                  (lineSelected)="onLineSelected($event)"
                />
              </generic-card>
            </section>
          }

          <!-- Comment Editor -->
          @if (showCommentEditor()) {
            <section class="comment-editor-section">
              <app-vpcr-comment-editor
                [filePath]="selectedFilePath()"
                [startLine]="selectedStartLine()"
                [endLine]="selectedEndLine()"
                [side]="selectedSide()"
                [severities]="content()?.severityScale || []"
                (commentSaved)="onCommentSaved($event)"
                (cancelled)="onCommentCancelled()"
              />
            </section>
          }

          <!-- Submission Summary -->
          @if (draftComments().length > 0) {
            <section class="draft-summary">
              <generic-card>
                <h3>{{ 'vpcr.yourComments' | t }} ({{ draftComments().length }})</h3>
                <div class="comments-summary">
                  @for (comment of draftComments(); track $index) {
                    <div class="comment-item">
                      <span class="comment-file">{{ comment.filePath }}</span>
                      <span class="comment-range">{{ comment.startLine }}-{{ comment.endLine }}</span>
                      <span class="comment-severity">{{ comment.severity }}</span>
                      <span class="comment-body">{{ comment.body }}</span>
                      <button genericButton variant="ghost" class="remove-comment" (click)="removeComment($index)">×</button>
                    </div>
                  } @empty {
                    <p class="no-comments">{{ 'vpcr.noCommentsYet' | t }}</p>
                  }
                </div>
              </generic-card>
            </section>
          }
        </div>
      }

      <!-- Submission Modal -->
      @if (showSubmissionModal()) {
        <app-vpcr-submission-modal
          [draftComments]="draftComments()"
          [severities]="content()?.severityScale || []"
          (submitted)="onSubmissionConfirm($event)"
          (cancelled)="onSubmissionCancelled()"
        />
      }
    </div>
  `,
  styles: `
    .vpcr-attempt {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      padding: 1rem;
    }

    .loading-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1rem;
      padding: 4rem 2rem;
      color: var(--tpi-text-secondary);
    }

    .attempt-container {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .attempt-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 2rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--tpi-border);
    }

    .header-content {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .header-content h2 {
      margin: 0;
    }

    .header-actions {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      align-items: flex-end;
    }

    .statement-section,
    .pr-section,
    .conventions-section,
    .diff-section,
    .comment-editor-section,
    .draft-summary {
      width: 100%;
    }

    .pr-info {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .pr-info p {
      margin: 0.25rem 0;
    }

    .conventions-list {
      list-style: none;
      padding: 0;
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .conventions-list li {
      padding: 0.5rem;
      background: var(--tpi-bg);
      border-radius: var(--tpi-radius-sm);
    }

    .comments-summary {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      max-height: 400px;
      overflow-y: auto;
    }

    .comment-item {
      display: grid;
      grid-template-columns: 1fr auto auto 2fr auto;
      gap: 0.75rem;
      padding: 0.75rem;
      background: var(--tpi-surface);
      border-radius: var(--tpi-radius-sm);
      border: 1px solid var(--tpi-border);
      align-items: center;
    }

    .comment-file {
      font-weight: 500;
      font-size: 0.875rem;
    }

    .comment-range {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
    }

    .comment-severity {
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      padding: 0.25rem 0.5rem;
      border-radius: var(--tpi-radius-sm);
    }

    .comment-body {
      font-size: 0.875rem;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .remove-comment {
      background: none;
      border: none;
      color: var(--tpi-danger);
      cursor: pointer;
      font-size: 1.25rem;
      line-height: 1;
      padding: 0.25rem;
    }

    .remove-comment:hover {
      opacity: 0.7;
    }

    .no-comments {
      text-align: center;
      color: var(--tpi-text-secondary);
      font-style: italic;
    }

    .submission-date {
      font-size: 0.875rem;
      color: var(--tpi-text-secondary);
      margin: 0.25rem 0 0 0;
    }

    /* Responsive */
    @media (max-width: 768px) {
      .attempt-header {
        flex-direction: column;
        align-items: stretch;
      }

      .header-actions {
        align-items: stretch;
      }

      .comment-item {
        grid-template-columns: 1fr;
        gap: 0.25rem;
      }

      .comment-file {
        grid-column: span 1;
      }

      .comment-range {
        grid-column: span 1;
      }

      .comment-severity {
        grid-column: span 1;
      }

      .comment-body {
        grid-column: span 1;
        white-space: normal;
      }

      .remove-comment {
        grid-column: span 1;
        text-align: right;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VirtualPeerReviewAttemptComponent {
  private readonly studentService = inject(VpcrStudentService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  readonly i18n = inject(I18nPort);

  readonly attemptId = input.required<string>();

  // State
  readonly showCommentEditor = signal(false);
  readonly selectedFilePath = signal<string>('');
  readonly selectedStartLine = signal<number>(0);
  readonly selectedEndLine = signal<number>(0);
  readonly selectedSide = signal<VpcrSide>('NEW');

  // Draft comments state
  readonly draftComments = signal<VpcrCommentDraft[]>([]);

  // Modal state
  readonly showSubmissionModal = signal(false);

  // Resources (created as signals to allow recreation when attemptId changes)
  readonly contentResource = computed(() => this.studentService.getReviewChallenge(this.attemptId()));
  readonly submissionResource = computed(() => this.studentService.getSubmission(this.attemptId()));

  // State derived from resources
  readonly content = computed(() => this.contentResource().value());
  readonly submission = computed(() => this.submissionResource().value());
  readonly submissionLoading = computed(() => this.submissionResource().isLoading());

  constructor() {
    // Reload content and submission when attemptId changes
    effect(() => {
      const id = this.attemptId();
      const contentRes = this.contentResource();
      const submissionRes = this.submissionResource();
      if (id) {
        contentRes.reload();
        submissionRes.reload();
      }
    });
  }

  readonly canSubmit = computed(() => {
    const hasContent = this.content() !== undefined;
    const hasNoSubmission = this.submission() === undefined;
    const hasCommentsOrSummary = this.draftComments().length > 0;
    return hasContent && hasNoSubmission && hasCommentsOrSummary;
  });

  openSubmissionModal(): void {
    this.showSubmissionModal.set(true);
  }

  onSubmissionConfirm(submission: { summary: string; decision: VpcrDecision }): void {
    const request: VpcrReviewSubmissionRequest = {
      summary: submission.summary,
      decision: submission.decision,
      comments: this.draftComments().map(c => ({
        file_path: c.filePath,
        target_type: c.targetType,
        start_line: c.startLine,
        end_line: c.endLine,
        side: c.side,
        pr_part: c.prPart,
        branch_role: c.branchRole,
        severity: c.severity,
        body: c.body,
        suggested_fix: c.suggestedFix,
      })),
    };

    this.studentService
      .submitReview(this.attemptId(), request)
      .subscribe({
        next: () => {
          this.toast.success(this.i18n.t('vpcr.submissionSuccess'));
          this.draftComments.set([]);
          this.showSubmissionModal.set(false);
          // eslint-disable-next-line @typescript-eslint/no-unsafe-call
          this.submissionResource.reload();
        },
        error: (err: Error) => {
          this.toast.error(err.message ?? this.i18n.t('vpcr.submissionError'));
        },
      });
  }

  onSubmissionCancelled(): void {
    this.showSubmissionModal.set(false);
  }

  onLineSelected(event: { filePath: string; lineNumber: number; side: VpcrSide }): void {
    this.selectedFilePath.set(event.filePath);
    this.selectedStartLine.set(event.lineNumber);
    this.selectedEndLine.set(event.lineNumber);
    this.selectedSide.set(event.side);
    this.showCommentEditor.set(true);
  }

  onCommentSaved(comment: VpcrCommentDraft): void {
    this.draftComments.update(comments => [...comments, comment]);
    this.showCommentEditor.set(false);
    this.toast.success(this.i18n.t('vpcr.commentSaved'));
  }

  onCommentCancelled(): void {
    this.showCommentEditor.set(false);
  }

  removeComment(index: number): void {
    this.draftComments.update(comments => {
      const newComments = [...comments];
      newComments.splice(index, 1);
      return newComments;
    });
  }

  reload(): void {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
    this.contentResource.reload();
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
    this.submissionResource.reload();
  }

  formatDate(dateString: string | null | undefined): string {
    if (!dateString) return '';
    return new Date(dateString).toLocaleString();
  }
}
