import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { TPipe } from '../../../../../core/i18n';
import {
  GenericButton,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericModal,
} from '@2026-p4-fe/ui';
import { ReviewCommentInput } from '../submission-code-viewer/submission-code-viewer.component';

export interface ReviewSubmissionBody {
  summary: string;
  decision: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT_ONLY';
  comments: readonly ReviewCommentInput[];
}

@Component({
  selector: 'app-review-submission-modal',
  standalone: true,
  imports: [
    CommonModule,
    TPipe,
    GenericButton,
    GenericInput,
    GenericSelect,
    GenericSelectOption,
    GenericModal,
  ],
  template: `
    <generic-modal
      [open]="true"
      [title]="'reviewSubmission.title' | t"
      (closed)="closed.emit()"
    >
      <div class="modal-body">
        <generic-select
          [label]="'reviewSubmission.decisionLabel' | t"
          [options]="decisionOptions"
          [value]="submission.decision"
          (valueChange)="updateSubmission({ decision: $event })"
        />
        <generic-input
          [label]="'reviewSubmission.summaryLabel' | t"
          [required]="true"
          [value]="submission.summary"
          (valueChange)="updateSubmission({ summary: $event })"
        />
        <div class="comments-list">
          <h3>{{ 'reviewSubmission.commentsTitle' | t }} ({{ submission.comments.length }})</h3>
          <ul class="list">
            @for (comment of submission.comments; track $index) {
              <li class="comment-item">
                <span class="file">{{ comment.filePath }}</span>
                <span class="range">{{ comment.startLine }}-{{ comment.endLine }}</span>
                <span class="severity">{{ comment.severity }}</span>
                <span class="body">{{ comment.body }}</span>
              </li>
            } @empty {
              <p class="empty">{{ 'reviewSubmission.noComments' | t }}</p>
            }
          </ul>
        </div>
      </div>
      <div class="modal-actions">
        <generic-button variant="ghost" size="md" (click)="closed.emit()">
          {{ 'common.cancel' | t }}
        </generic-button>
        <generic-button
          variant="primary"
          size="md"
          [disabled]="!submission.summary"
          (click)="submit.emit(submission)"
        >
          {{ 'common.submit' | t }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    .modal-body {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      padding: 1rem 0;
    }
    .comments-list {
      margin-top: 1rem;
    }
    .list {
      list-style: none;
      padding: 0;
      margin: 0.5rem 0;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      max-height: 300px;
      overflow-y: auto;
    }
    .comment-item {
      padding: 0.5rem;
      background: var(--tpi-bg);
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-sm);
      font-size: 0.75rem;
      display: grid;
      grid-template-columns: 1fr auto auto;
      gap: 1rem;
    }
    .file { font-weight: bold; }
    .severity { 
      font-weight: bold; 
      text-transform: uppercase; 
    }
    .empty {
      text-align: center;
      color: #999;
      font-style: italic;
    }
    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 1rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewSubmissionModalComponent {
  readonly i18n = inject(I18nPort);

  readonly submissionInput = input.required<ReviewSubmissionBody>();
  readonly submit = output<ReviewSubmissionBody>();
  readonly closed = output<void>();

  readonly submission = signal<ReviewSubmissionBody>({
    summary: '',
    decision: 'COMMENT_ONLY',
    comments: [],
  });

  constructor() {
    effect(() => {
      this.submission.set(this.submissionInput());
    });
  }

  readonly decisionOptions: GenericSelectOption[] = [
    { value: 'APPROVE', label: 'Approve' },
    { value: 'REQUEST_CHANGES', label: 'Request Changes' },
    { value: 'COMMENT_ONLY', label: 'Comment Only' },
  ];

  updateSubmission(patch: Partial<ReviewSubmissionBody>) {
    this.submission.update(s => ({ ...s, ...patch }));
  }

  submit() {
    this.submit.emit(this.submission());
  }

}
