import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  untracked,
} from '@angular/core';

import { GenericButton, GenericEmptyState, GenericSkeleton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HttpGenericService } from '../../../../../../core/http';

import { EvidenceAttemptInfoService } from '../../data-access/evidence-attempt-info.service';
import { SubmissionFiles } from '../../../../practical-review/data-access/attempt-feedback.models';
import { attemptEndpoint } from '../../../data-access/practical-challenges.service';
import {
  dimensionRows,
  readFailure,
  technicalState,
} from '../../../../practical-review/data-access/attempt-feedback.rules';
import {
  SubmittedCodeComponent,
  CodeState,
} from '../../../../practical-review/ui/submitted-code/submitted-code.component';
import { formatEvidenceTimestamp } from '../../evidence-timestamps';
import { DimensionBreakdownComponent } from '../../../../practical-review/ui/dimension-breakdown/dimension-breakdown.component';

/** Professor-authorized attempt reads; never opens a workspace or substitutes current files. */
@Component({
  selector: 'app-evidence-challenge-info',
  imports: [
    GenericButton,
    GenericEmptyState,
    GenericSkeleton,
    TPipe,
    SubmittedCodeComponent,
    DimensionBreakdownComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (summaryOnly()) {
      <section class="info-section" aria-labelledby="attempt-result-title">
        <h3 id="attempt-result-title">{{ 'evidencePanel.tabs.info.attemptResult' | t }}</h3>
        @if (attempt(); as data) {
          <strong>{{ data.challengeTitle }}</strong>
        }
        @if (correction.isLoading() || submission.isLoading()) {
          <generic-skeleton variant="text" [lines]="2" />
        } @else {
          @if (submissionData(); as data) {
            @if (data.submittedAt) {
              <p>
                {{ 'practicalReview.delivery.submittedAt' | t }}: {{ timestamp(data.submittedAt) }}
              </p>
            } @else {
              <p>{{ 'evidencePanel.tabs.info.notSubmitted' | t }}</p>
            }
          }
          @if (correctionData(); as data) {
            <p>{{ 'evidencePanel.tabs.info.status.' + correctionState() | t }}</p>
            <p>
              {{ 'evidencePanel.tabs.info.technicalQuality' | t }}:
              {{ data.quality ?? ('evidencePanel.tabs.info.pending' | t) }}
            </p>
          } @else {
            <p>{{ 'evidencePanel.tabs.info.summaryUnavailable' | t }}</p>
          }
          @if (correctionData()) {
            <p>{{ 'evidencePanel.tabs.info.gradeScope' | t }}</p>
          }
        }
      </section>
    } @else {
      <section
        class="info-section"
        aria-labelledby="challenge-statement-title"
        [attr.aria-busy]="context.isLoading()"
      >
        <h3 id="challenge-statement-title">{{ 'evidencePanel.tabs.info.requested' | t }}</h3>
        @if (context.isLoading()) {
          <generic-skeleton variant="text" [lines]="3" />
        } @else if (context.error()) {
          <generic-empty-state
            role="status"
            [title]="'evidencePanel.tabs.info.contextError' | t"
            [description]="'evidencePanel.tabs.info.contextErrorBody' | t"
          >
            <generic-button action variant="secondary" (click)="context.reload()">
              {{ 'common.actions.retry' | t }}
            </generic-button>
          </generic-empty-state>
        } @else if (attempt(); as data) {
          <strong>{{ data.challengeTitle }}</strong>
          <p>{{ 'evidencePanel.tabs.info.statementScope' | t }}</p>
          <p class="statement">
            {{ data.statement || ('evidencePanel.tabs.info.noStatement' | t) }}
          </p>
        }
      </section>
      <section
        class="info-section"
        aria-labelledby="teacher-submission-title"
        [attr.aria-busy]="submission.isLoading()"
      >
        <h3 id="teacher-submission-title">{{ 'evidencePanel.tabs.info.delivered' | t }}</h3>
        <p>{{ 'evidencePanel.tabs.info.submissionScope' | t }}</p>
        @if (submission.isLoading()) {
          <generic-skeleton variant="text" [lines]="2" />
        } @else if (submission.error()) {
          <generic-empty-state
            role="status"
            [title]="
              (submissionFailure() === 'unavailable'
                ? 'evidencePanel.tabs.info.submissionError'
                : 'evidencePanel.tabs.info.loadFailed'
              ) | t
            "
            [description]="
              (submissionFailure() === 'unavailable'
                ? 'evidencePanel.tabs.info.submissionErrorBody'
                : 'evidencePanel.tabs.info.loadFailedBody'
              ) | t
            "
          >
            <generic-button action variant="secondary" (click)="submission.reload()">
              {{ 'common.actions.retry' | t }}
            </generic-button>
          </generic-empty-state>
        } @else if (submissionData(); as data) {
          @if (data.submittedAt) {
            <p>
              {{ 'practicalReview.delivery.submittedAt' | t }}: {{ timestamp(data.submittedAt) }}
            </p>
          } @else {
            <p>{{ 'evidencePanel.tabs.info.notSubmitted' | t }}</p>
          }
        }
        @if (!submission.isLoading() && !submission.error() && submissionData()?.filesAvailable) {
          <app-submitted-code
            [state]="codeState()"
            [failure]="codeFailure()"
            [files]="filesList()"
            [selectedPath]="selectedPath()"
            (selected)="selectedPath.set($event)"
            (retry)="files.reload()"
          />
        }
      </section>
      <section
        class="info-section"
        aria-labelledby="teacher-correction-title"
        [attr.aria-busy]="correction.isLoading()"
      >
        <h3 id="teacher-correction-title">{{ 'evidencePanel.tabs.info.correction' | t }}</h3>
        <p>{{ 'evidencePanel.tabs.info.gradeScope' | t }}</p>
        @if (correction.isLoading()) {
          <generic-skeleton variant="text" [lines]="3" />
        } @else if (correction.error()) {
          <generic-empty-state
            role="status"
            [title]="
              (correctionFailure() === 'unavailable'
                ? 'evidencePanel.tabs.info.correctionError'
                : 'evidencePanel.tabs.info.loadFailed'
              ) | t
            "
            [description]="
              (correctionFailure() === 'unavailable'
                ? 'evidencePanel.tabs.info.correctionErrorBody'
                : 'evidencePanel.tabs.info.loadFailedBody'
              ) | t
            "
          >
            <generic-button action variant="secondary" (click)="correction.reload()">
              {{ 'common.actions.retry' | t }}
            </generic-button>
          </generic-empty-state>
        } @else if (correctionData(); as data) {
          <p>{{ 'evidencePanel.tabs.info.status.' + correctionState() | t }}</p>
          <p>
            {{ 'evidencePanel.tabs.info.technicalQuality' | t }}:
            {{ data.quality ?? ('evidencePanel.tabs.info.pending' | t) }}
          </p>
          @if (dimensions().length) {
            <app-dimension-breakdown [rows]="dimensions()" [showWeightDetails]="false" />
          }
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--page-gap);
      min-width: 0;
    }
    .info-section {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
      padding-block: var(--space-4);
      border-top: 1px solid var(--tpi-border);
    }
    h3 {
      margin: 0;
      font-family: var(--font-ui);
      font-size: var(--fs-h3);
    }
    p {
      margin: 0;
      max-width: 70ch;
      color: var(--tpi-text-secondary);
      overflow-wrap: anywhere;
    }
    .statement {
      white-space: pre-wrap;
      color: var(--tpi-text);
      line-height: 1.7;
    }
  `,
})
export class EvidenceChallengeInfoComponent {
  private readonly info = inject(EvidenceAttemptInfoService);
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);
  readonly attemptId = input.required<string>();
  readonly summaryOnly = input(false);
  readonly context = this.info.context;
  readonly attempt = computed(() =>
    this.context.hasValue() && this.context.value()?.id === this.attemptId()
      ? this.context.value()
      : null,
  );
  readonly correction = this.info.correction;
  readonly submission = this.info.submission;
  readonly correctionFailure = computed(() =>
    this.correction.error() ? readFailure(this.correction.error()) : null,
  );
  readonly submissionFailure = computed(() =>
    this.submission.error() ? readFailure(this.submission.error()) : null,
  );
  readonly correctionData = computed(() =>
    this.correction.hasValue() && this.correction.value()?.attemptId === this.attemptId()
      ? this.correction.value()
      : null,
  );
  readonly submissionData = computed(() =>
    this.submission.hasValue() && this.submission.value()?.attemptId === this.attemptId()
      ? this.submission.value()
      : null,
  );
  readonly correctionState = computed(() => {
    const data = this.correctionData();
    return data ? technicalState(data) : 'pending';
  });
  readonly dimensions = computed(() => {
    const data = this.correctionData();
    return data ? dimensionRows(data) : [];
  });
  readonly files = this.http.resource<SubmissionFiles>(() =>
    !this.summaryOnly() && this.submissionData()?.filesAvailable
      ? `${attemptEndpoint(this.attemptId())}/submission/files`
      : undefined,
  );
  readonly filesList = computed(() =>
    this.files.hasValue() && this.files.value()?.attemptId === this.attemptId()
      ? (this.files.value()?.files ?? [])
      : [],
  );
  readonly selectedPath = linkedSignal({
    source: this.filesList,
    computation: files => files[0]?.path ?? '',
  });
  readonly codeFailure = computed(() =>
    this.files.error() ? readFailure(this.files.error()) : null,
  );
  readonly codeState = computed<CodeState>(() =>
    this.files.isLoading()
      ? 'loading'
      : this.files.error()
        ? this.codeFailure() === 'unavailable'
          ? 'unavailable'
          : 'failed'
        : this.filesList().length
          ? 'ready'
          : 'unavailable',
  );
  timestamp(value: string | null | undefined): string {
    return formatEvidenceTimestamp(value, this.i18n.locale());
  }
  constructor() {
    let previousAttemptId: string | undefined;
    effect(() => {
      const id = this.attemptId();
      // Angular's idle request branch discards late values but does not abort a pending load.
      // An explicit local reset cancels it before another attempt can be inspected.
      if (previousAttemptId !== undefined && previousAttemptId !== id) {
        untracked(() => this.files.set(undefined));
      }
      previousAttemptId = id;
      this.info.select(id);
    });
  }
}
