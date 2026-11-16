import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';

import { DatePipe } from '@angular/common';
import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericPageLoading,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { httpStatusOf } from '../../../../../core/models/problem-details.model';
import { generateUuidV4 } from '../../../../../core/utils/secure-random-uuid';
import {
  AttemptReturnLink,
  attemptReturnLink,
  goToReturnLink,
} from '../../../data-access/attempt-roadmap-link';
import { ReviewSubmissionService } from '../../data-access/review-submission.service';
import {
  VpcrStudentDraft,
  clearVpcrStudentDraft,
  readVpcrStudentDraft,
  saveVpcrStudentDraft,
  vpcrStudentDraftKey,
} from '../../data-access/review-challenge-drafts.store';
import {
  VPCR_BRANCH_ROLES,
  VPCR_MAX_BODY_CHARS,
  VPCR_MAX_COMMENTS,
  VPCR_MAX_SUGGESTED_FIX_CHARS,
  VPCR_MAX_SUMMARY_CHARS,
  VPCR_PR_PARTS,
  VPCR_SEVERITIES,
  VpcrBranchRole,
  VpcrCommentDraft,
  VpcrDecision,
  VpcrPrPart,
  VpcrReviewContentStudentResponse,
  VpcrReviewSubmissionResponse,
  VpcrSeverity,
  VpcrSide,
  VpcrSubmissionLimits,
  VpcrTargetType,
  isVpcrBranchRole,
  isVpcrLanguage,
  isVpcrPrPart,
  isVpcrSeverity,
  isVpcrTargetType,
  toVpcrCommentInput,
  vpcrCommentProblems,
} from '../../data-access/review-challenge.models';
import {
  VpcrDiffLinePick,
  VpcrDiffSelection,
  VpcrDiffViewerComponent,
} from '../../ui/vpcr-diff-viewer/vpcr-diff-viewer.component';

const DEFAULT_LIMITS: VpcrSubmissionLimits = {
  maxComments: VPCR_MAX_COMMENTS,
  maxBodyChars: VPCR_MAX_BODY_CHARS,
  maxSuggestedFixChars: VPCR_MAX_SUGGESTED_FIX_CHARS,
  maxSummaryChars: VPCR_MAX_SUMMARY_CHARS,
};

/** Student attempt screen for a virtual peer code review. */
@Component({
  selector: 'app-review-attempt-page',
  standalone: true,
  imports: [
    DatePipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericPageLoading,
    GenericSelect,
    GenericTextarea,
    TPipe,
    VpcrDiffViewerComponent,
  ],
  template: `
    @if (loading()) {
      <generic-page-loading [title]="'vpcr.loadingContent' | t" [loading]="true" />
    } @else if (contentError(); as message) {
      <generic-callout tone="danger" [title]="'vpcr.errorLoadingTitle' | t">
        <p>{{ message }}</p>
        <generic-button action variant="ghost" size="sm" (click)="reloadContent()">
          {{ 'common.actions.retry' | t }}
        </generic-button>
      </generic-callout>
    } @else if (!content()) {
      <generic-empty-state
        [title]="'vpcr.unavailableTitle' | t"
        [description]="'vpcr.unavailableBody' | t"
      >
        <generic-button action variant="secondary" size="sm" (click)="reloadContent()">
          {{ 'common.actions.retry' | t }}
        </generic-button>
      </generic-empty-state>
    } @else if (submittedReview(); as review) {
      <main class="page">
        <header class="page-header">
          <h1>{{ 'vpcr.submittedReview' | t }}</h1>
          <div class="actions">
            <generic-badge tone="success">{{ review.status ?? 'SUBMITTED' }}</generic-badge>
            <generic-badge tone="primary">{{ decisionLabel(review.decision) | t }}</generic-badge>
          </div>
        </header>
        <div class="meta">
          @if (review.submittedAt) {
            <span>{{ 'vpcr.submittedAt' | t }}: {{ review.submittedAt | date: 'medium' }}</span>
          }
          <span>{{ 'vpcr.decision' | t }}: {{ decisionLabel(review.decision) | t }}</span>
        </div>
        @if (review.summary) {
          <generic-callout tone="info" [title]="'vpcr.submissionSummary' | t">
            {{ review.summary }}
          </generic-callout>
        }
        <section class="section">
          <h2>{{ 'vpcr.yourComments' | t }}</h2>
          @for (comment of review.comments; track comment.id ?? $index) {
            <article class="comment">
              <header>
                <generic-badge tone="primary">
                  {{ targetLabel(comment.targetType) | t }}
                </generic-badge>
                @if (comment.severity) {
                  <generic-badge [tone]="severityTone(comment.severity)">
                    {{ severityLabel(comment.severity) | t }}
                  </generic-badge>
                }
                <span class="muted">{{ commentLocation(comment) }}</span>
              </header>
              <p>{{ comment.body }}</p>
              @if (comment.suggestedFix) {
                <p class="suggestion">
                  <strong>{{ 'vpcr.suggestedFix' | t }}:</strong>
                  {{ comment.suggestedFix }}
                </p>
              }
            </article>
          } @empty {
            <p class="muted">{{ 'vpcr.noCommentsYet' | t }}</p>
          }
        </section>
        <generic-button variant="secondary" size="sm" (click)="back()">
          {{ 'vpcr.backToCourse' | t }}
        </generic-button>
      </main>
    } @else if (content(); as current) {
      <main class="page">
        <header class="page-header">
          <div>
            <h1>{{ current.title || ('vpcr.untitled' | t) }}</h1>
            <div class="meta">
              <span>{{ languageLabel(current.language) }}</span>
              <span>{{ current.contentLanguage }}</span>
              @if (current.pullRequest; as pr) {
                <span>{{ 'vpcr.pullRequest' | t }} #{{ pr.number }}</span>
              }
            </div>
          </div>
          <div class="actions">
            <generic-button variant="ghost" size="sm" (click)="back()">
              {{ 'vpcr.backToCourse' | t }}
            </generic-button>
          </div>
        </header>

        @if (pendingLocalDraft()) {
          <generic-callout tone="info" [title]="'vpcr.localDraft.restoreTitle' | t">
            <p>{{ 'vpcr.localDraft.restoreMessage' | t }}</p>
            <div action>
              <generic-button variant="primary" size="sm" (click)="restoreLocalDraft()">
                {{ 'vpcr.localDraft.restore' | t }}
              </generic-button>
              <generic-button variant="ghost" size="sm" (click)="discardLocalDraft()">
                {{ 'vpcr.localDraft.discard' | t }}
              </generic-button>
            </div>
          </generic-callout>
        }
        @if (localDraftMessage(); as message) {
          <generic-callout tone="warning" [title]="'vpcr.localDraft.unavailableTitle' | t">
            {{ message | t }}
          </generic-callout>
        }
        @if (localDraftState() === 'saving') {
          <p aria-live="polite">{{ 'vpcr.localDraft.saving' | t }}</p>
        } @else if (localDraftState() === 'saved') {
          <p aria-live="polite">{{ 'vpcr.localDraft.saved' | t }}</p>
        }

        @if (current.statement) {
          <section class="section statement">{{ current.statement }}</section>
        }

        @if (current.pullRequest; as pr) {
          <section class="section card">
            <h2>{{ 'vpcr.pullRequest' | t }}</h2>
            <dl class="details">
              <dt>{{ 'vpcr.prTitle' | t }}</dt>
              <dd>{{ pr.title }}</dd>
              <dt>{{ 'vpcr.prAuthor' | t }}</dt>
              <dd>{{ pr.author }}</dd>
              <dt>{{ 'vpcr.prDescription' | t }}</dt>
              <dd>{{ pr.description }}</dd>
              <dt>{{ 'vpcr.headBranch' | t }}</dt>
              <dd>{{ pr.headBranch }}</dd>
              <dt>{{ 'vpcr.baseBranch' | t }}</dt>
              <dd>{{ pr.baseBranch }}</dd>
            </dl>
          </section>
        }

        @if (current.conventions.length) {
          <section class="section card">
            <h2>{{ 'vpcr.conventions' | t }}</h2>
            <ul>
              @for (convention of current.conventions; track convention) {
                <li>{{ convention }}</li>
              }
            </ul>
          </section>
        }

        <section class="section">
          <h2>{{ 'vpcr.codeChanges' | t }}</h2>
          <app-vpcr-diff-viewer
            [files]="current.diff.files"
            [allowedSides]="studentSides"
            [selection]="selection()"
            (linePicked)="pickLine($event)"
          />
        </section>

        <section class="section card">
          <h2>{{ 'vpcr.addComment' | t }}</h2>
          <div class="grid three">
            <generic-select
              [label]="'vpcr.targetType' | t"
              [options]="targetOptions"
              [value]="targetType()"
              (valueChange)="setTargetType($event)"
            />
            <generic-select
              [label]="'vpcr.severity' | t"
              [options]="severityOptions()"
              [value]="severity()"
              (valueChange)="setSeverity($event)"
            />
            @if (targetType() === 'FILE') {
              <generic-select
                [label]="'vpcr.file' | t"
                [options]="fileOptions()"
                [value]="filePath()"
                (valueChange)="setFilePath($event)"
              />
            }
          </div>
          @if (targetType() === 'FILE') {
            <div class="grid three">
              <generic-select
                [label]="'vpcr.side' | t"
                [options]="sideOptions"
                [value]="side()"
                (valueChange)="setSide($event)"
              />
              <generic-input
                [label]="'vpcr.startLine' | t"
                type="number"
                [value]="startLine()"
                (valueChange)="setStartLine($event)"
              />
              <generic-input
                [label]="'vpcr.endLine' | t"
                type="number"
                [value]="endLine()"
                (valueChange)="setEndLine($event)"
              />
            </div>
          } @else {
            <div class="grid two">
              <generic-select
                [label]="'vpcr.prPart' | t"
                [options]="prPartOptions"
                [value]="prPart()"
                (valueChange)="setPrPart($event)"
              />
              @if (prPart() === 'BRANCH') {
                <generic-select
                  [label]="'vpcr.branchRole' | t"
                  [options]="branchRoleOptions"
                  [value]="branchRole() ?? ''"
                  (valueChange)="setBranchRole($event)"
                />
              }
            </div>
          }
          <generic-textarea
            [label]="'vpcr.commentBody' | t"
            [value]="body()"
            (valueChange)="setBody($event)"
            [maxLength]="limits().maxBodyChars"
            [showCount]="true"
            [rows]="3"
          />
          <generic-textarea
            [label]="'vpcr.suggestedFix' | t"
            [value]="suggestedFix()"
            (valueChange)="setSuggestedFix($event)"
            [maxLength]="limits().maxSuggestedFixChars"
            [showCount]="true"
            [rows]="2"
          />
          @if (selection(); as selected) {
            <p class="muted">
              {{ 'vpcr.selectedRange' | t }}: {{ selected.filePath }}:{{ selected.startLine }}-{{
                selected.endLine
              }}
              [{{ selected.side }}]
            </p>
          }
          <generic-button
            variant="secondary"
            size="sm"
            (click)="addComment()"
            [disabled]="comments().length >= limits().maxComments"
          >
            {{ 'vpcr.addComment' | t }}
          </generic-button>
          @if (problems().length) {
            <generic-callout tone="danger" [title]="'vpcr.errors.invalidComment' | t">
              <ul>
                @for (problem of problems(); track problem) {
                  <li>{{ problem | t }}</li>
                }
              </ul>
            </generic-callout>
          }
        </section>

        <section class="section card">
          <div class="section-heading">
            <h2>
              {{ 'vpcr.yourComments' | t }} ({{ comments().length }}/{{ limits().maxComments }})
            </h2>
          </div>
          @for (comment of comments(); track $index; let index = $index) {
            <article class="comment">
              <header>
                <generic-badge tone="primary">
                  {{ targetLabel(comment.targetType) | t }}
                </generic-badge>
                <generic-badge [tone]="severityTone(comment.severity)">
                  {{ severityLabel(comment.severity) | t }}
                </generic-badge>
                <span class="muted">{{ commentLocation(comment) }}</span>
                <generic-button variant="ghost" size="sm" (click)="removeComment(index)">
                  {{ 'common.actions.delete' | t }}
                </generic-button>
              </header>
              <p>{{ comment.body }}</p>
              @if (comment.suggestedFix) {
                <p class="suggestion">
                  <strong>{{ 'vpcr.suggestedFix' | t }}:</strong>
                  {{ comment.suggestedFix }}
                </p>
              }
            </article>
          } @empty {
            <p class="muted">{{ 'vpcr.noCommentsYet' | t }}</p>
          }
        </section>

        <section class="section card">
          <h2>{{ 'vpcr.submitReview' | t }}</h2>
          <generic-select
            [label]="'vpcr.decision' | t"
            [options]="decisionOptions"
            [value]="decision()"
            (valueChange)="setDecision($event)"
          />
          <generic-textarea
            [label]="'vpcr.submissionSummary' | t"
            [value]="summary()"
            (valueChange)="setSummary($event)"
            [maxLength]="limits().maxSummaryChars"
            [showCount]="true"
            [rows]="4"
          />
          @if (submitMessage(); as message) {
            <generic-callout [tone]="submitTone()" [title]="'vpcr.submissionError' | t">
              {{ message }}
            </generic-callout>
          }
          <generic-button
            variant="primary"
            size="md"
            (click)="submit()"
            [disabled]="submitting() || !comments().length"
          >
            {{ 'vpcr.submitReview' | t }}
          </generic-button>
        </section>
      </main>
    }
  `,
  styles: `
    .page {
      max-width: 78rem;
      margin: 0 auto;
      padding: 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }
    .page-header,
    .section-heading,
    .comment header,
    .actions,
    .meta {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    .page-header,
    .section-heading,
    .comment header {
      justify-content: space-between;
    }
    .page-header h1,
    .section h2 {
      margin: 0;
    }
    .meta,
    .muted {
      color: var(--text-secondary);
      font-size: var(--fs-sm);
    }
    .section {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .statement {
      white-space: pre-wrap;
    }
    .card,
    .comment {
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-card);
      background: var(--bg-surface);
      padding: 0.75rem;
    }
    .grid {
      display: grid;
      gap: 0.75rem;
    }
    .two {
      grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    }
    .three {
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    }
    .details {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.35rem 0.75rem;
      margin: 0;
    }
    .details dt {
      color: var(--text-secondary);
    }
    .details dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .suggestion {
      border-left: 2px solid var(--accent-primary);
      padding-left: 0.5rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewAttemptPageComponent {
  readonly attemptId = input<string>();

  private readonly submissionService = inject(ReviewSubmissionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  readonly resolvedAttemptId = computed(
    () => this.attemptId() ?? this.route.snapshot.paramMap.get('attemptId') ?? '',
  );
  readonly contentResource = this.submissionService.getReviewChallenge(this.resolvedAttemptId());
  readonly submissionResource = this.submissionService.getSubmission(this.resolvedAttemptId());

  readonly localSubmission = signal<VpcrReviewSubmissionResponse | null>(null);
  readonly submittedReview = computed(
    () =>
      this.localSubmission() ??
      (this.submissionResource.hasValue() ? this.submissionResource.value() : undefined),
  );
  readonly content = computed<VpcrReviewContentStudentResponse | undefined>(() =>
    this.contentResource.hasValue() ? this.contentResource.value() : undefined,
  );
  readonly loading = computed(
    () => this.contentResource.isLoading() && !this.contentResource.hasValue(),
  );
  readonly contentError = computed(() => {
    const error = this.contentResource.error();
    if (!error || httpStatusOf(error) === 404) return null;
    return httpStatusOf(error) === 403
      ? this.i18n.t('vpcr.errors.forbidden')
      : this.i18n.t('vpcr.errorLoadingMessage');
  });
  readonly limits = computed(() => this.content()?.limits ?? DEFAULT_LIMITS);

  readonly targetType = signal<VpcrTargetType>('FILE');
  readonly severity = signal<VpcrSeverity>('MAJOR');
  readonly filePath = signal('');
  readonly side = signal<VpcrSide>('NEW');
  readonly startLine = signal('1');
  readonly endLine = signal('1');
  readonly prPart = signal<VpcrPrPart>('GENERAL');
  readonly branchRole = signal<VpcrBranchRole | null>(null);
  readonly body = signal('');
  readonly suggestedFix = signal('');
  readonly comments = signal<readonly VpcrCommentDraft[]>([]);
  readonly decision = signal<VpcrDecision>('COMMENT_ONLY');
  readonly summary = signal('');
  readonly problems = signal<readonly string[]>([]);
  readonly submitMessage = signal<string | null>(null);
  readonly submitTone = signal<'info' | 'success' | 'warning' | 'danger'>('danger');
  readonly submitting = signal(false);
  readonly selection = signal<VpcrDiffSelection | null>(null);
  readonly pendingLocalDraft = signal<VpcrStudentDraft | null>(null);
  readonly localDraftMessage = signal<string | null>(null);
  readonly localDraftState = signal<'idle' | 'saving' | 'saved'>('idle');

  private idempotencyKey: string | null = null;
  private readonly checkedDraftKey = signal<string | null>(null);
  private readonly draftTouched = signal(false);
  private readonly studentDraftKey = computed(() => {
    const attemptId = this.resolvedAttemptId();
    const contentVersionId = this.content()?.contentVersionId;
    return attemptId && contentVersionId ? vpcrStudentDraftKey(attemptId, contentVersionId) : null;
  });

  protected readonly targetOptions: GenericSelectOption[] = [
    { value: 'FILE', label: this.i18n.t('vpcr.targetTypeFile') },
    { value: 'PR_MESSAGE', label: this.i18n.t('vpcr.targetTypePrMessage') },
  ];
  protected readonly studentSides: readonly VpcrSide[] = ['NEW'];
  protected readonly sideOptions: GenericSelectOption[] = [
    { value: 'NEW', label: this.i18n.t('vpcr.sideNew') },
  ];
  protected readonly prPartOptions: GenericSelectOption[] = VPCR_PR_PARTS.map(part => ({
    value: part,
    label: this.i18n.t(`vpcr.prPart${this.capitalize(part)}`),
  }));
  protected readonly branchRoleOptions: GenericSelectOption[] = VPCR_BRANCH_ROLES.map(role => ({
    value: role,
    label: this.i18n.t(`vpcr.branchRole${this.capitalize(role)}`),
  }));
  protected readonly decisionOptions: GenericSelectOption[] = [
    { value: 'APPROVE', label: this.i18n.t('vpcr.decisionApprove') },
    { value: 'REQUEST_CHANGES', label: this.i18n.t('vpcr.decisionRequestChanges') },
    { value: 'COMMENT_ONLY', label: this.i18n.t('vpcr.decisionCommentOnly') },
  ];
  protected readonly severityOptions = computed<GenericSelectOption[]>(() =>
    (this.content()?.severityScale ?? VPCR_SEVERITIES).map(severity => ({
      value: severity,
      label: this.i18n.t(`vpcr.severity${this.capitalize(severity)}`),
    })),
  );
  protected readonly fileOptions = computed<GenericSelectOption[]>(() =>
    (this.content()?.diff.files ?? []).map(file => ({ value: file.path, label: file.path })),
  );

  constructor() {
    effect(() => {
      const files = this.content()?.diff.files ?? [];
      if (!this.filePath() && files[0]) this.filePath.set(files[0].path);
    });
    effect(() => {
      const submission = this.submittedReview();
      if (submission) this.comments.set([]);
    });
    effect(() => {
      const content = this.content();
      if (content && !content.contentVersionId) {
        this.localDraftMessage.set('vpcr.localDraft.versionUnavailable');
        return;
      }
      const key = this.studentDraftKey();
      if (!key || this.checkedDraftKey() === key) return;

      const status = this.submissionResource.status();
      if (status !== 'resolved' && status !== 'error') return;
      if (status === 'error' && httpStatusOf(this.submissionResource.error()) !== 404) return;

      if (this.submittedReview()) {
        if (!clearVpcrStudentDraft(key)) {
          this.localDraftMessage.set('vpcr.localDraft.storageError');
        }
        this.draftTouched.set(false);
        this.checkedDraftKey.set(key);
        return;
      }

      const result = readVpcrStudentDraft(key);
      this.checkedDraftKey.set(key);
      if (result.kind === 'draft') {
        if (result.value.contentVersionId !== this.content()?.contentVersionId) {
          this.localDraftMessage.set('vpcr.localDraft.invalid');
          return;
        }
        this.pendingLocalDraft.set(result.value);
      } else if (result.kind === 'invalid') {
        this.localDraftMessage.set('vpcr.localDraft.invalid');
      } else if (result.kind === 'unavailable') {
        this.localDraftMessage.set('vpcr.localDraft.storageError');
      }
    });
    effect(onCleanup => {
      const key = this.studentDraftKey();
      if (
        !key ||
        this.checkedDraftKey() !== key ||
        this.pendingLocalDraft() ||
        !this.draftTouched() ||
        this.submittedReview()
      )
        return;

      const draft = this.currentLocalDraft();
      if (!draft) return;
      const timeout = setTimeout(() => {
        if (saveVpcrStudentDraft(key, draft)) {
          this.localDraftMessage.set(null);
          this.localDraftState.set('saved');
        } else {
          this.localDraftMessage.set('vpcr.localDraft.storageError');
          this.localDraftState.set('idle');
        }
      }, 1000);
      onCleanup(() => clearTimeout(timeout));
    });
  }

  protected setTargetType(value: string): void {
    if (isVpcrTargetType(value)) {
      this.targetType.set(value);
      this.problems.set([]);
      this.invalidateKey();
    }
  }

  protected setSeverity(value: string): void {
    if (isVpcrSeverity(value)) {
      this.severity.set(value);
      this.invalidateKey();
    }
  }

  protected setFilePath(value: string): void {
    this.filePath.set(value);
    this.selection.set(null);
    this.invalidateKey();
  }

  protected setSide(value: string): void {
    if (value === 'NEW') {
      this.side.set('NEW');
      this.selection.set(null);
      this.invalidateKey();
    }
  }

  protected setStartLine(value: string): void {
    this.startLine.set(value);
    this.invalidateKey();
  }

  protected setEndLine(value: string): void {
    this.endLine.set(value);
    this.invalidateKey();
  }

  protected setPrPart(value: string): void {
    if (isVpcrPrPart(value)) {
      this.prPart.set(value);
      if (value !== 'BRANCH') this.branchRole.set(null);
      this.invalidateKey();
    }
  }

  protected setBranchRole(value: string): void {
    if (isVpcrBranchRole(value)) {
      this.branchRole.set(value);
      this.invalidateKey();
    }
  }

  protected setBody(value: string): void {
    this.body.set(value);
    this.invalidateKey();
  }

  protected setSuggestedFix(value: string): void {
    this.suggestedFix.set(value);
    this.invalidateKey();
  }

  protected setDecision(value: string): void {
    if (value === 'APPROVE' || value === 'REQUEST_CHANGES' || value === 'COMMENT_ONLY') {
      this.decision.set(value);
      this.invalidateKey();
    }
  }

  protected setSummary(value: string): void {
    this.summary.set(value);
    this.invalidateKey();
  }

  protected pickLine(pick: VpcrDiffLinePick): void {
    if (pick.kind === 'DEL') return;
    const side = 'NEW';
    const number = pick.newLine;
    if (number === null) return;
    this.side.set(side);
    this.filePath.set(pick.filePath);
    const current = this.selection();
    if (current?.filePath !== pick.filePath || current.side !== side) {
      this.selection.set({ filePath: pick.filePath, side, startLine: number, endLine: number });
      this.startLine.set(String(number));
      this.endLine.set(String(number));
    } else {
      const next = {
        ...current,
        startLine: Math.min(current.startLine, number),
        endLine: Math.max(current.endLine, number),
      };
      this.selection.set(next);
      this.startLine.set(String(next.startLine));
      this.endLine.set(String(next.endLine));
    }
    this.invalidateKey();
  }

  protected addComment(): void {
    const draft = this.draft();
    const validation = vpcrCommentProblems(draft, this.limits());
    if (validation.length) {
      this.problems.set(validation);
      return;
    }
    if (this.comments().length >= this.limits().maxComments) {
      this.problems.set(['vpcr.validation.commentsLimit']);
      return;
    }
    this.comments.update(comments => [...comments, draft]);
    this.problems.set([]);
    this.body.set('');
    this.suggestedFix.set('');
    this.selection.set(null);
    this.invalidateKey();
  }

  protected removeComment(index: number): void {
    this.comments.update(comments => comments.filter((_, current) => current !== index));
    this.invalidateKey();
  }

  protected restoreLocalDraft(): void {
    const draft = this.pendingLocalDraft();
    if (!draft) return;
    if (
      draft.comments.length > this.limits().maxComments ||
      draft.summary.length > this.limits().maxSummaryChars ||
      draft.comments.some(comment => vpcrCommentProblems(comment, this.limits()).length > 0)
    ) {
      this.localDraftMessage.set('vpcr.localDraft.incompatible');
      return;
    }

    this.comments.set(draft.comments);
    this.decision.set(draft.decision);
    this.summary.set(draft.summary);
    this.filePath.set(draft.activeFile);
    this.pendingLocalDraft.set(null);
    this.draftTouched.set(true);
    this.localDraftState.set('saving');
    this.invalidateKey();
  }

  protected discardLocalDraft(): void {
    const key = this.studentDraftKey();
    if (key && !clearVpcrStudentDraft(key)) {
      this.localDraftMessage.set('vpcr.localDraft.storageError');
      return;
    }
    this.pendingLocalDraft.set(null);
    this.localDraftMessage.set(null);
  }

  protected submit(): void {
    if (this.submitting()) return;
    if (!this.comments().length) {
      this.problems.set(['vpcr.validation.commentsRequired']);
      return;
    }
    if (this.summary().length > this.limits().maxSummaryChars) {
      this.problems.set(['vpcr.validation.summaryLimit']);
      return;
    }
    this.idempotencyKey ??= generateUuidV4();
    this.submitting.set(true);
    this.problems.set([]);
    this.submitMessage.set(null);
    this.submissionService
      .submitReview(
        this.resolvedAttemptId(),
        {
          summary: this.summary().trim() || null,
          decision: this.decision(),
          comments: this.comments().map(toVpcrCommentInput),
        },
        this.idempotencyKey,
      )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.submitting.set(false)),
      )
      .subscribe({
        next: response => {
          const key = this.studentDraftKey();
          if (key && !clearVpcrStudentDraft(key)) {
            this.localDraftMessage.set('vpcr.localDraft.storageError');
          }
          this.draftTouched.set(false);
          this.localDraftState.set('idle');
          this.localSubmission.set(response);
          this.submitTone.set('success');
          this.submitMessage.set(this.i18n.t('vpcr.submissionSuccess'));
        },
        error: (error: unknown) => {
          const status = httpStatusOf(error);
          if (status === 409) {
            this.submissionResource.reload();
            this.submitTone.set('warning');
            this.submitMessage.set(this.i18n.t('vpcr.submissionAlreadySubmitted'));
            return;
          }
          this.submitTone.set('danger');
          this.submitMessage.set(
            status === 404
              ? this.i18n.t('vpcr.errors.notFound')
              : status === 403
                ? this.i18n.t('vpcr.errors.forbidden')
                : this.i18n.t('vpcr.errors.submit'),
          );
        },
      });
  }

  protected reloadContent(): void {
    this.contentResource.reload();
    this.submissionResource.reload();
  }

  protected back(): void {
    const link = this.returnLink();
    if (link) {
      goToReturnLink(this.router, link.target);
    } else {
      void this.router.navigate(['/courses']);
    }
  }

  protected commentLocation(comment: {
    targetType?: string | null;
    filePath?: string | null;
    startLine?: number | null;
    endLine?: number | null;
    side?: string | null;
    prPart?: string | null;
    branchRole?: string | null;
  }): string {
    if (comment.targetType === 'PR_MESSAGE') {
      const part = comment.prPart
        ? this.i18n.t(`vpcr.prPart${this.capitalize(comment.prPart)}`)
        : this.i18n.t('vpcr.pullRequest');
      const role = comment.branchRole
        ? ` / ${this.i18n.t(`vpcr.branchRole${this.capitalize(comment.branchRole)}`)}`
        : '';
      return `${part}${role}`;
    }
    return `${comment.filePath ?? ''}:${comment.startLine ?? ''}-${comment.endLine ?? ''} [${comment.side ?? ''}]`;
  }

  protected languageLabel(language: string | null): string {
    if (!language) return '';
    return isVpcrLanguage(language)
      ? this.i18n.t(`vpcr.programmingLanguage.${language.toLowerCase()}`)
      : language;
  }

  protected targetLabel(target: string | null | undefined): string {
    return target === 'PR_MESSAGE' ? 'vpcr.targetTypePrMessage' : 'vpcr.targetTypeFile';
  }
  protected severityLabel(severity: VpcrSeverity | null): string {
    return severity ? `vpcr.severity${this.capitalize(severity)}` : 'vpcr.severity';
  }

  protected severityTone(severity: VpcrSeverity | null): 'danger' | 'gold' | 'primary' | 'neutral' {
    if (severity === 'BLOCKER') return 'danger';
    if (severity === 'MAJOR') return 'gold';
    if (severity === 'MINOR') return 'primary';
    return 'neutral';
  }

  protected decisionLabel(decision: VpcrDecision | null): string {
    if (decision === 'APPROVE') return 'vpcr.decisionApprove';
    if (decision === 'REQUEST_CHANGES') return 'vpcr.decisionRequestChanges';
    if (decision === 'COMMENT_ONLY') return 'vpcr.decisionCommentOnly';
    return 'vpcr.decision';
  }

  private returnLink(): AttemptReturnLink | null {
    return attemptReturnLink(this.router, this.router.url, this.route.snapshot.queryParamMap);
  }

  private draft(): VpcrCommentDraft {
    return {
      targetType: this.targetType(),
      filePath: this.targetType() === 'FILE' ? this.filePath() : '',
      side: this.targetType() === 'FILE' ? this.side() : 'NEW',
      startLine: this.targetType() === 'FILE' ? Number(this.startLine()) : 0,
      endLine: this.targetType() === 'FILE' ? Number(this.endLine()) : 0,
      prPart: this.targetType() === 'PR_MESSAGE' ? this.prPart() : 'GENERAL',
      branchRole: this.targetType() === 'PR_MESSAGE' ? this.branchRole() : null,
      severity: this.severity(),
      body: this.body(),
      suggestedFix: this.suggestedFix(),
    };
  }

  private invalidateKey(): void {
    this.idempotencyKey = null;
    this.problems.set([]);
    this.draftTouched.set(true);
    this.localDraftState.set('saving');
  }

  private currentLocalDraft(): VpcrStudentDraft | null {
    const contentVersionId = this.content()?.contentVersionId;
    if (!contentVersionId) return null;
    return {
      schemaVersion: 1,
      contentVersionId,
      comments: this.comments(),
      decision: this.decision(),
      summary: this.summary(),
      activeFile: this.filePath(),
      updatedAt: new Date().toISOString(),
    };
  }

  private capitalize(value: string): string {
    return value.charAt(0) + value.slice(1).toLowerCase();
  }
}
