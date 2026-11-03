import { HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCodeBlock,
  GenericDisclosure,
  GenericEmptyState,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../../core/http';
import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import {
  AttemptSimilarity,
  MatchedFragment,
  evidenceSimilarityEndpoint,
  similarityPercent,
} from '../../data-access/evidence-integrity';
import { formatEvidenceTimestamp } from '../../evidence-timestamps';

/** Translation key suffix of a comparison job that has not produced a result. */
const STATUS_KEYS: Readonly<Record<string, string>> = {
  NOT_REGISTERED: 'notRegistered',
  PENDING: 'pending',
  CLAIMED: 'pending',
  SKIPPED: 'skipped',
  FAILED: 'failed',
};

/**
 * The submissions of the same course that look like this attempt, with the stretches they share side by
 * side. It is a comparison to read, never an alert: it says so, and it never shows anything of another
 * course (the backend only returns the course of the attempt).
 */
@Component({
  selector: 'app-evidence-similarity',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCodeBlock,
    GenericDisclosure,
    GenericEmptyState,
    GenericSkeleton,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="similarity__notice" role="note">
      {{ 'evidencePanel.integrity.similarity.notice' | t }}
    </p>
    @if (similarity.isLoading()) {
      <generic-skeleton variant="text" [lines]="3" />
    } @else if (similarity.error()) {
      <generic-empty-state
        [title]="'evidencePanel.integrity.loadError.title' | t"
        [description]="'evidencePanel.integrity.loadError.description' | t"
      >
        <generic-button action variant="secondary" (click)="similarity.reload()">
          {{ 'evidencePanel.retry' | t }}
        </generic-button>
      </generic-empty-state>
    } @else if (data(); as result) {
      @if (statusKey(); as pending) {
        <generic-callout
          tone="info"
          [title]="'evidencePanel.integrity.similarity.status.' + pending + '.title' | t"
        >
          {{ 'evidencePanel.integrity.similarity.status.' + pending + '.description' | t }}
        </generic-callout>
      } @else if (result.pairs.length === 0) {
        <generic-empty-state
          [title]="'evidencePanel.integrity.similarity.empty.title' | t"
          [description]="'evidencePanel.integrity.similarity.empty.description' | t"
        />
      } @else {
        <ul class="similarity__list">
          @for (pair of result.pairs; track pair.otherAttemptId) {
            <li>
              <generic-card padding="md">
                <header class="similarity__head">
                  <h4>
                    {{
                      'evidencePanel.integrity.similarity.pair.student'
                        | t: { student: pair.otherStudentId ?? pair.otherAttemptId }
                    }}
                  </h4>
                  <generic-badge tone="neutral">
                    {{
                      'evidencePanel.integrity.similarity.pair.score'
                        | t: { percent: percent(pair.score) }
                    }}
                  </generic-badge>
                </header>
                <p class="similarity__meta">
                  {{
                    'evidencePanel.integrity.similarity.pair.computed'
                      | t: { date: timestamp(pair.computedAt) }
                  }}
                </p>
                @if (pair.fragments.length > 0) {
                  <generic-disclosure
                    [title]="
                      'evidencePanel.integrity.similarity.pair.fragments'
                        | t: { count: pair.fragments.length }
                    "
                  >
                    <ul class="similarity__fragments">
                      @for (fragment of pair.fragments; track $index) {
                        <li class="similarity__fragment">
                          <section>
                            <h5>{{ 'evidencePanel.integrity.similarity.pair.thisAttempt' | t }}</h5>
                            @if (fragment.snippetA) {
                              <generic-code-block
                                [code]="fragment.snippetA"
                                [filename]="
                                  label(fragment.fileA, fragment.startLineA, fragment.endLineA)
                                "
                              />
                            } @else {
                              <p>{{ 'evidencePanel.integrity.similarity.pair.noText' | t }}</p>
                            }
                          </section>
                          <section>
                            <h5>
                              {{ 'evidencePanel.integrity.similarity.pair.otherAttempt' | t }}
                            </h5>
                            @if (fragment.snippetB) {
                              <generic-code-block
                                [code]="fragment.snippetB"
                                [filename]="
                                  label(fragment.fileB, fragment.startLineB, fragment.endLineB)
                                "
                              />
                            } @else {
                              <p>{{ 'evidencePanel.integrity.similarity.pair.noText' | t }}</p>
                            }
                          </section>
                        </li>
                      }
                    </ul>
                  </generic-disclosure>
                }
              </generic-card>
            </li>
          }
        </ul>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
    }
    .similarity__notice {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .similarity__list,
    .similarity__fragments {
      display: grid;
      gap: var(--space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .similarity__head {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      align-items: center;
      justify-content: space-between;
    }
    .similarity__head h4 {
      margin: 0;
    }
    .similarity__meta {
      margin: var(--space-1) 0 var(--space-3);
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
    .similarity__fragment {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
      gap: var(--space-3);
    }
    .similarity__fragment h5 {
      margin: 0 0 var(--space-1);
      font-size: var(--fs-small);
    }
  `,
})
export class EvidenceSimilarityComponent {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  /** The attempt whose similar submissions are read. */
  readonly attemptId = input.required<string>();

  readonly similarity = this.http.resource<AttemptSimilarity>(() => ({
    url: evidenceSimilarityEndpoint(this.attemptId()),
    context: new HttpContext().set(SKIP_ERROR_TOAST, true),
  }));

  readonly data = computed(() =>
    this.similarity.status() === 'error' ? undefined : this.similarity.value(),
  );

  /** Set while the comparison has no result to show; null once it is done. */
  readonly statusKey = computed(() => {
    const status = this.data()?.status;
    if (status === undefined || status === 'DONE') return null;
    return Object.hasOwn(STATUS_KEYS, status) ? STATUS_KEYS[status] : 'pending';
  });

  percent(score: number): number {
    return similarityPercent(score);
  }

  timestamp(value: string): string {
    return formatEvidenceTimestamp(value, this.regionalFormat);
  }

  /** The file and the lines of one side of a fragment. */
  label(file: string, from: number, to: number): string {
    return this.i18n.t('evidencePanel.integrity.similarity.pair.lines', { file, from, to });
  }

  protected readonly fragmentTrack = (fragment: MatchedFragment): string =>
    `${fragment.fileA}:${fragment.startLineA}`;
}
