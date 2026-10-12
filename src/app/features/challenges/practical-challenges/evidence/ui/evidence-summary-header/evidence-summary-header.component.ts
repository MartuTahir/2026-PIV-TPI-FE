import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { EvidenceFlag, EvidenceSummary } from '../../evidence-panel.models';
import { formatEvidenceTimestamp } from '../../evidence-timestamps';
import { ALL_CONFIDENCE_LABELS, normalizeConfidenceCounts } from '../../evidence-panel.state';
import { ConfidenceLabelComponent } from '../confidence-label/confidence-label.component';
import { EvidenceFlagsPanelComponent } from '../evidence-flags-panel/evidence-flags-panel.component';
import { EvidenceGapBlockComponent } from '../evidence-gap-block/evidence-gap-block.component';

/** Institutional tone of an anchor status. */
const ANCHOR_TONES: Readonly<Record<string, 'green' | 'red' | 'neutral'>> = {
  VERIFIED: 'green',
  MISMATCH: 'red',
  UNANCHORED: 'neutral',
};

/**
 * The summary header of the evidence panel (DSH-002): sessions, chain verdict,
 * flags, confidence counts and per-day anchor status. It never shows a score or a
 * verdict about the student (TML-020).
 */
@Component({
  selector: 'app-evidence-summary-header',
  imports: [
    GenericBadge,
    TPipe,
    ConfidenceLabelComponent,
    EvidenceFlagsPanelComponent,
    EvidenceGapBlockComponent,
  ],
  template: `
    <section class="summary" [attr.aria-label]="'evidencePanel.summary.ariaLabel' | t">
      <div class="summary__block">
        <h3 class="summary__title">{{ 'evidencePanel.summary.anchors.title' | t }}</h3>
        @if (summary().anchors.length === 0) {
          <p class="summary__empty">{{ 'evidencePanel.summary.anchors.empty' | t }}</p>
        } @else {
          <ul class="summary__anchors">
            @for (anchor of summary().anchors; track anchor.day) {
              <li>
                <generic-badge [tone]="anchorTone(anchor.status)" appearance="outline" size="sm">
                  {{ anchor.day }} · {{ anchor.status }}
                </generic-badge>
              </li>
            }
          </ul>
        }
      </div>

      <div class="summary__block">
        <h3 class="summary__title">{{ 'evidencePanel.summary.sessions.title' | t }}</h3>
        @if (summary().sessions.length === 0) {
          <p class="summary__empty">{{ 'evidencePanel.summary.sessions.empty' | t }}</p>
        } @else {
          <ul class="summary__sessions">
            @for (session of summary().sessions; track session.sessionId) {
              <li>
                {{ session.sessionId }} · {{ session.state }} · {{ timestamp(session.startedAt) }}
                <generic-badge
                  [tone]="session.chainVerdict === 'OK' ? 'green' : 'red'"
                  appearance="outline"
                  size="sm"
                >
                  {{ session.chainVerdict }}
                </generic-badge>
              </li>
            }
          </ul>
        }
      </div>

      <div class="summary__block">
        <h3 class="summary__title">{{ 'evidencePanel.summary.chain.title' | t }}</h3>
        <generic-badge
          [tone]="summary().chainVerdict === 'OK' ? 'green' : 'red'"
          appearance="outline"
          size="sm"
        >
          {{ summary().chainVerdict }}
        </generic-badge>
      </div>

      <div class="summary__block">
        <h3 class="summary__title">{{ 'evidencePanel.summary.confidence.title' | t }}</h3>
        <ul class="summary__counts">
          @for (label of labels; track label) {
            <li>
              <app-confidence-label [label]="label" />
              <span class="summary__count">{{ counts()[label] }}</span>
            </li>
          }
        </ul>
      </div>

      <div class="summary__block">
        <h3 class="summary__title">{{ 'evidencePanel.summary.flags.title' | t }}</h3>
        <app-evidence-flags-panel
          [flags]="summary().flags"
          (flagClicked)="flagClicked.emit($event)"
        />
      </div>

      <div class="summary__block">
        <h3 class="summary__title">{{ 'evidencePanel.summary.gaps.title' | t }}</h3>
        @if (summary().gaps.length === 0) {
          <p class="summary__empty">{{ 'evidencePanel.summary.gaps.empty' | t }}</p>
        } @else {
          <ul class="summary__gaps">
            @for (gap of summary().gaps; track gap.kind + gap.from + gap.to) {
              <li>
                <app-evidence-gap-block [gap]="gap" />
              </li>
            }
          </ul>
        }
      </div>

      <div class="summary__block">
        <h3 class="summary__title">{{ 'evidencePanel.summary.capturers.title' | t }}</h3>
        @if (summary().capturers.length === 0) {
          <p class="summary__empty">{{ 'evidencePanel.summary.capturers.empty' | t }}</p>
        } @else {
          <ul class="summary__capturers">
            @for (capturer of summary().capturers; track capturer.component) {
              <li>
                <generic-badge
                  [tone]="capturer.state === 'ACTIVE' ? 'green' : 'red'"
                  appearance="outline"
                  size="sm"
                >
                  {{ capturer.component }} · {{ capturer.state }}
                </generic-badge>
                @if (capturer.reason) {
                  <span class="summary__capturer-reason">{{ capturer.reason }}</span>
                }
              </li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styles: `
    .summary {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .summary__title {
      margin: 0 0 0.25rem;
      font-size: 0.875rem;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: var(--tpi-text-secondary, #4b5563);
    }
    .summary__empty {
      margin: 0;
      color: var(--tpi-text-secondary, #4b5563);
    }
    .summary__anchors,
    .summary__sessions,
    .summary__counts {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      align-items: center;
    }
    .summary__count {
      font-weight: 600;
    }
    .summary__gaps {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }
    .summary__capturers {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }
    .summary__capturer-reason {
      color: var(--tpi-text-secondary, #4b5563);
      font-size: 0.8125rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidenceSummaryHeaderComponent {
  private readonly i18n = inject(I18nPort);

  /** The summary to present. */
  readonly summary = input.required<EvidenceSummary>();

  /** Emitted when the user clicks a flag, re-emitted for the container. */
  readonly flagClicked = output<EvidenceFlag>();

  /**
   * One backend instant, formatted for display with the active language locale.
   * @param value ISO-8601 instant
   * @returns the formatted instant
   */
  timestamp(value: string | null | undefined): string {
    return formatEvidenceTimestamp(value, this.i18n.locale());
  }

  /** The three labels, always present. */
  readonly labels = ALL_CONFIDENCE_LABELS;

  /**
   * The confidence counts, normalized to the three labels.
   */
  readonly counts = computed(() => normalizeConfidenceCounts(this.summary().confidenceCounts));

  /**
   * The institutional tone of an anchor status.
   * @param status the anchor status
   * @returns the tone
   */
  anchorTone(status: string): 'green' | 'red' | 'neutral' {
    return ANCHOR_TONES[status] ?? 'neutral';
  }
}
