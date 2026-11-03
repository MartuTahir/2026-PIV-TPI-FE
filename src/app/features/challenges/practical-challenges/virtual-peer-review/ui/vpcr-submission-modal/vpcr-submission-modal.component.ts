import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { TPipe } from '../../../../../core/i18n';
import { I18nPort } from '../../../../../core/i18n';
import {
  GenericButton,
  GenericInput,
  GenericModal,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { VpcrDecision, VpcrCommentDraft, VpcrSeverity } from '../../data-access';

/** Submission form data. */
export interface VpcrSubmissionFormData {
  summary: string;
  decision: VpcrDecision;
}

@Component({
  selector: 'app-vpcr-submission-modal',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TPipe,
    GenericButton,
    GenericInput,
    GenericModal,
    GenericSelect,
    GenericSelectOption,
    GenericTextarea,
  ],
  template: `
    <generic-modal
      [open]="true"
      [title]="'vpcr.submitReview' | t"
      (closed)="cancelled.emit()"
      class="submission-modal"
    >
      <div class="modal-content">
        <!-- Summary -->
        <generic-textarea
          [label]="'vpcr.submissionSummary' | t"
          [required]="true"
          [value]="summary()"
          (valueChange)="summary.set($event)"
          [placeholder]="'vpcr.summarizeYourReview' | t"
          [rows]="3"
        />

        <!-- Decision -->
        <generic-select
          [label]="'vpcr.decision' | t"
          [required]="true"
          [value]="decision()"
          [options]="decisionOptions"
          (valueChange)="decision.set($event)"
        />

        <!-- Comments summary -->
        @if (draftComments().length > 0) {
          <div class="comments-summary">
            <h4>{{ 'vpcr.yourComments' | t }} ({{ draftComments().length }})</h4>
            <div class="comments-list">
              @for (comment of draftComments(); track $index) {
                <div class="comment-item">
                  <div class="comment-header">
                    <span class="comment-file">{{ comment.filePath }}</span>
                    <span class="comment-severity">{{ getSeverityLabel(comment.severity) }}</span>
                  </div>
                  <div class="comment-body">{{ comment.body }}</div>
                  @if (comment.suggestedFix) {
                    <div class="comment-fix">
                      <strong>{{ 'vpcr.suggestedFix' | t }}:</strong>
                      <code>{{ comment.suggestedFix }}</code>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        }

        @if (draftComments().length === 0) {
          <generic-select
            [label]="'vpcr.noCommentsWarning' | t"
            [value]="'none'"
            [options]="[{ value: 'none', label: 'vpcr.noCommentsSelected' | t }]"
            disabled
          />
        }
      </div>

      <div class="modal-actions">
        <generic-button variant="ghost" size="md" (click)="cancelled.emit()">
          {{ 'common.cancel' | t }}
        </generic-button>
        <generic-button
          variant="primary"
          size="md"
          [disabled]="!canSubmit()"
          (click)="submit()"
        >
          {{ 'vpcr.submitReview' | t }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    .submission-modal {
      max-width: 700px;
      width: 90vw;
    }

    .modal-content {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      padding: 1rem 0;
    }

    .comments-summary {
      margin-top: 1rem;
    }

    .comments-summary h4 {
      margin: 0 0 0.75rem 0;
      font-size: 1rem;
    }

    .comments-list {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      max-height: 300px;
      overflow-y: auto;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-sm);
      padding: 0.75rem;
    }

    .comment-item {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0.5rem;
      background: var(--tpi-bg);
      border-radius: var(--tpi-radius-sm);
      font-size: 0.875rem;
    }

    .comment-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .comment-file {
      font-weight: 500;
      font-family: monospace;
    }

    .comment-severity {
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      padding: 0.25rem 0.5rem;
      border-radius: var(--tpi-radius-sm);
    }

    .comment-body {
      white-space: pre-wrap;
    }

    .comment-fix {
      font-size: 0.8rem;
      background: var(--tpi-surface);
      padding: 0.25rem 0.5rem;
      border-radius: var(--tpi-radius-sm);
      margin-top: 0.25rem;
    }

    .comment-fix code {
      font-family: monospace;
      font-size: 0.8rem;
    }

    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 1rem;
      padding-top: 1rem;
      border-top: 1px solid var(--tpi-border);
    }

    generic-textarea,
    generic-select {
      width: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VpcrSubmissionModalComponent {
  private readonly i18n = inject(I18nPort);

  // Inputs
  readonly draftComments = input<readonly VpcrCommentDraft[]>([]);
  readonly severities = input<readonly string[]>(['BLOCKER', 'MAJOR', 'MINOR', 'SUGGESTION']);

  // Outputs
  readonly submitted = output<VpcrSubmissionFormData>();
  readonly cancelled = output<void>();

  // Form state
  readonly summary = signal<string>('');
  readonly decision = signal<VpcrDecision>('COMMENT_ONLY');

  // Options
  readonly decisionOptions: GenericSelectOption[] = [
    { value: 'APPROVE', label: this.i18n.t('vpcr.decisionApprove') },
    { value: 'REQUEST_CHANGES', label: this.i18n.t('vpcr.decisionRequestChanges') },
    { value: 'COMMENT_ONLY', label: this.i18n.t('vpcr.decisionCommentOnly') },
  ];

  readonly canSubmit = computed(() => {
    const s = this.summary();
    return s.trim().length > 0;
  });

  submit(): void {
    this.submitted.emit({
      summary: this.summary(),
      decision: this.decision(),
    });
  }

  getSeverityLabel(severity: VpcrSeverity): string {
    const key = `vpcr.severity${severity.charAt(0).toUpperCase() + severity.slice(1).toLowerCase()}`;
    return this.i18n.t(key);
  }
}
