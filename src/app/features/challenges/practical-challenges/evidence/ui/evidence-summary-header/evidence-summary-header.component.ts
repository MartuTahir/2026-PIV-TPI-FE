import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericCard, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { ConfidenceLabel, EvidenceFlag, EvidenceSummary } from '../../evidence-panel.models';
import { formatEvidenceTimestamp } from '../../evidence-timestamps';
import { ALL_CONFIDENCE_LABELS, normalizeConfidenceCounts } from '../../evidence-panel.state';
import { EvidenceFlagsPanelComponent } from '../evidence-flags-panel/evidence-flags-panel.component';
import { EvidenceGapBlockComponent } from '../evidence-gap-block/evidence-gap-block.component';

/** Institutional tone of an anchor status. */
const ANCHOR_TONES: Readonly<Record<string, 'success' | 'danger' | 'neutral'>> = {
  VERIFIED: 'success',
  MISMATCH: 'danger',
  UNANCHORED: 'neutral',
};

/**
 * Institutional tone of a per-session chain verdict. The wire carries a raw
 * string, so an unknown verdict falls back to `neutral` and renders verbatim.
 */
const VERDICT_TONES: Readonly<Record<string, 'success' | 'danger' | 'neutral'>> = {
  OK: 'success',
  BREAK: 'danger',
};

/**
 * Institutional tone of a capture component state (CON-502). The read derives it
 * from the last `CAPTURE_INTERRUPTED` / `CAPTURE_RESUMED` the agent reported per
 * component, so there are exactly two values: `ACTIVE` is recording and
 * `INTERRUPTED` stopped without resuming. An unknown state falls back to
 * `neutral` and renders verbatim.
 */
const CAPTURER_TONES: Readonly<Record<string, 'success' | 'gold' | 'neutral'>> = {
  ACTIVE: 'success',
  INTERRUPTED: 'gold',
};

/**
 * Institutional tone of an assessment session state (CON-301): `ACTIVE` is live,
 * `ENDED` closed normally, `EXPIRED` ran out of time and `REVOKED` was closed by
 * a logout, an administrator or a newer session. An unknown state falls back to
 * `neutral`, so a future state renders verbatim instead of disappearing.
 */
const SESSION_STATE_TONES: Readonly<
  Record<string, 'success' | 'primary' | 'gold' | 'danger' | 'neutral'>
> = {
  ACTIVE: 'success',
  ENDED: 'primary',
  EXPIRED: 'gold',
  REVOKED: 'danger',
};

/** Translation key suffix of each confidence category. */
const CONFIDENCE_LABEL_KEYS: Readonly<Record<ConfidenceLabel, string>> = {
  ATTESTED: 'attested',
  CORROBORATED: 'corroborated',
  CLIENT_REPORTED: 'clientReported',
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
    GenericCard,
    GenericTitle,
    TPipe,
    EvidenceFlagsPanelComponent,
    EvidenceGapBlockComponent,
  ],
  template: `
    <section class="summary" [attr.aria-label]="'evidencePanel.summary.ariaLabel' | t">
      <header class="summary__header">
        <div>
          <p class="summary__eyebrow">{{ 'evidencePanel.summary.eyebrow' | t }}</p>
          <generic-title [level]="1">{{ 'evidencePanel.summary.title' | t }}</generic-title>
          <p class="summary__attempt">
            {{ 'evidencePanel.summary.attempt' | t }}
            <code>{{ summary().attemptId }}</code>
          </p>
        </div>
        <div class="summary__integrity">
          <div class="summary__chain">
            <span class="summary__label">{{ 'evidencePanel.summary.chain.title' | t }}</span>
            <generic-badge
              [tone]="verdictTone(summary().chainVerdict)"
              [appearance]="verdictTone(summary().chainVerdict) === 'neutral' ? 'outline' : 'soft'"
              size="sm"
            >
              {{ summary().chainVerdict }}
            </generic-badge>
          </div>
          <ul
            class="summary__anchors"
            [attr.aria-label]="'evidencePanel.summary.anchors.title' | t"
          >
            @if (summary().anchors.length === 0) {
              <li class="summary__empty">{{ 'evidencePanel.summary.anchors.empty' | t }}</li>
            } @else {
              @for (anchor of summary().anchors; track anchor.day) {
                <li>
                  <generic-badge
                    [tone]="anchorTone(anchor.status)"
                    [appearance]="anchorTone(anchor.status) === 'neutral' ? 'outline' : 'soft'"
                    size="sm"
                  >
                    {{ anchor.day }} · {{ anchor.status }}
                  </generic-badge>
                </li>
              }
            }
          </ul>
        </div>
      </header>

      <generic-card class="summary__card">
        <section aria-labelledby="evidence-sessions-title">
          <h2 class="summary__title" id="evidence-sessions-title">
            {{ 'evidencePanel.summary.sessions.title' | t }}
          </h2>
          @if (summary().sessions.length === 0) {
            <p class="summary__empty">{{ 'evidencePanel.summary.sessions.empty' | t }}</p>
          } @else {
            <ul class="summary__sessions">
              @for (session of summary().sessions; track session.sessionId) {
                <li class="summary__session">
                  <div class="summary__session-top">
                    <code class="summary__session-id">{{ session.sessionId }}</code>
                    <generic-badge
                      [tone]="sessionStateTone(session.state)"
                      [appearance]="
                        sessionStateTone(session.state) === 'neutral' ? 'outline' : 'soft'
                      "
                      size="sm"
                    >
                      <span class="tpi-sr-only">
                        {{ 'evidencePanel.summary.sessions.state' | t }}:
                      </span>
                      {{ session.state }}
                    </generic-badge>
                  </div>
                  <div class="summary__session-bottom">
                    <p class="summary__session-time">
                      <span class="tpi-sr-only">
                        {{ 'evidencePanel.summary.sessions.started' | t }}:
                      </span>
                      <time [attr.datetime]="session.startedAt">
                        {{ timestamp(session.startedAt) }}
                      </time>
                      @if (session.endedAt; as endedAt) {
                        <span class="summary__session-sep" aria-hidden="true">→</span>
                        <span class="tpi-sr-only">
                          {{ 'evidencePanel.summary.sessions.ended' | t }}:
                        </span>
                        <time [attr.datetime]="endedAt">{{ timestamp(endedAt) }}</time>
                      }
                    </p>
                    <generic-badge
                      [tone]="verdictTone(session.chainVerdict)"
                      [appearance]="
                        verdictTone(session.chainVerdict) === 'neutral' ? 'outline' : 'soft'
                      "
                      size="sm"
                    >
                      {{ session.chainVerdict }}
                    </generic-badge>
                  </div>
                </li>
              }
            </ul>
          }
        </section>
      </generic-card>

      <div class="summary__grid">
        <generic-card class="summary__card">
          <section aria-labelledby="evidence-confidence-title">
            <h2 class="summary__title" id="evidence-confidence-title">
              {{ 'evidencePanel.summary.confidence.title' | t }}
            </h2>
            <div
              class="summary__confidence-bar"
              role="img"
              [attr.aria-label]="confidenceBarLabel()"
            >
              @for (label of labels; track label) {
                <span
                  class="summary__confidence-segment"
                  [class.summary__confidence-segment--attested]="label === 'ATTESTED'"
                  [class.summary__confidence-segment--corroborated]="label === 'CORROBORATED'"
                  [class.summary__confidence-segment--reported]="label === 'CLIENT_REPORTED'"
                  [style.width]="confidenceWidth(label)"
                ></span>
              }
            </div>
            @if (confidenceTotal() === 0) {
              <p class="summary__empty">{{ 'evidencePanel.summary.confidence.empty' | t }}</p>
            }
            <div
              class="summary__confidence-cards"
              role="group"
              [attr.aria-label]="'evidencePanel.summary.confidence.title' | t"
            >
              @for (label of labels; track label) {
                <button
                  type="button"
                  class="summary__ckey"
                  [class.summary__ckey--active]="confidenceFilter() === label"
                  [attr.aria-pressed]="confidenceFilter() === label"
                  (click)="onConfidenceSelection(label, confidenceFilter() !== label)"
                >
                  <span class="summary__ckey-n">
                    <i
                      class="summary__ckey-mark"
                      [class.summary__ckey-mark--attested]="label === 'ATTESTED'"
                      [class.summary__ckey-mark--corroborated]="label === 'CORROBORATED'"
                      aria-hidden="true"
                    ></i>
                    {{ counts()[label] }}
                  </span>
                  <span class="summary__ckey-t">{{ confidenceName(label) }}</span>
                  <span class="summary__ckey-d">{{ confidenceDescription(label) }}</span>
                </button>
              }
            </div>
            <p class="summary__hint">{{ 'evidencePanel.summary.confidence.hint' | t }}</p>
          </section>
        </generic-card>

        <generic-card class="summary__card">
          <section aria-labelledby="evidence-capturers-title">
            <h2 class="summary__title" id="evidence-capturers-title">
              {{ 'evidencePanel.summary.capturers.title' | t }}
            </h2>
            @if (summary().capturers.length === 0) {
              <p class="summary__empty">{{ 'evidencePanel.summary.capturers.empty' | t }}</p>
            } @else {
              <ul class="summary__capturers">
                @for (capturer of summary().capturers; track capturer.component) {
                  <li class="summary__capturer">
                    <span
                      class="summary__capturer-dot"
                      [class.summary__capturer-dot--down]="
                        capturerTone(capturer.state) !== 'success'
                      "
                      aria-hidden="true"
                    ></span>
                    <span class="summary__capturer-name">{{ capturer.component }}</span>
                    <generic-badge
                      [tone]="capturerTone(capturer.state)"
                      [appearance]="capturerTone(capturer.state) === 'neutral' ? 'outline' : 'soft'"
                      size="sm"
                    >
                      {{ capturer.state }}
                    </generic-badge>
                    @if (capturer.reason) {
                      <span class="summary__capturer-reason">{{ capturer.reason }}</span>
                    }
                  </li>
                }
              </ul>
            }
          </section>
        </generic-card>
      </div>

      <div class="summary__grid summary__grid--secondary">
        <generic-card class="summary__card">
          <section aria-labelledby="evidence-flags-title">
            <h2 class="summary__title" id="evidence-flags-title">
              {{ 'evidencePanel.summary.flags.title' | t }}
            </h2>
            <app-evidence-flags-panel
              [flags]="summary().flags"
              (flagClicked)="flagClicked.emit($event)"
            />
          </section>
        </generic-card>

        <generic-card class="summary__card">
          <section aria-labelledby="evidence-gaps-title">
            <h2 class="summary__title" id="evidence-gaps-title">
              {{ 'evidencePanel.summary.gaps.title' | t }}
            </h2>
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
          </section>
        </generic-card>
      </div>
    </section>
  `,
  styles: `
    .summary {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }
    .summary__header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-end;
      gap: 1rem 1.5rem;
    }
    .summary__eyebrow,
    .summary__attempt {
      margin: 0;
      color: var(--tpi-text-secondary, #475669);
    }
    .summary__eyebrow {
      font-family: var(--tpi-font-mono, 'IBM Plex Mono', monospace);
      font-size: 0.75rem;
      letter-spacing: 0.02em;
    }
    generic-title {
      display: block;
      margin-block: 0.25rem;
      font-size: clamp(1.5rem, 2.5vw, 2rem);
      font-weight: 700;
      letter-spacing: -0.01em;
      line-height: 1.15;
    }
    .summary__attempt {
      overflow-wrap: anywhere;
    }
    .summary__attempt code,
    .summary__session-id {
      font-family: var(--tpi-font-mono, 'IBM Plex Mono', monospace);
    }
    .summary__integrity {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1rem;
    }
    /* The chain label, its badge and the anchor badges share one axis: every
       wrapper is a flex row, so a badge adds no line-box space below the label
       next to it. */
    .summary__chain,
    .summary__anchors {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .summary__anchors li {
      display: flex;
      align-items: center;
    }
    .summary__label {
      color: var(--tpi-text-secondary, #475669);
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.08em;
      line-height: 1;
      text-transform: uppercase;
    }
    .summary__title {
      margin: 0 0 0.875rem;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--tpi-text-secondary, #475669);
    }
    .summary__card {
      display: block;
      min-width: 0;
    }
    .summary__empty {
      margin: 0;
      color: var(--tpi-text-secondary, #475669);
    }
    .summary__grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1.25rem;
    }
    .summary__grid--secondary {
      align-items: start;
    }
    .summary__anchors,
    .summary__capturers,
    .summary__gaps {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .summary__anchors {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .summary__sessions {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 1fr));
      gap: 0.75rem;
      list-style: none;
      margin: 0;
      padding: 0;
    }
    /* One session per card, in two lines: the id with the state as a badge at its
       right, then the timestamps with the chain verdict at the right. */
    .summary__session {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      min-width: 0;
      padding: 0.875rem 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
    }
    .summary__session-top,
    .summary__session-bottom {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.375rem 1rem;
      min-width: 0;
    }
    .summary__session-id {
      overflow-wrap: anywhere;
      font-size: 0.8125rem;
      font-weight: 700;
    }
    .summary__session-time {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.375rem;
      margin: 0;
      color: var(--tpi-text-secondary);
      font-family: var(--tpi-font-mono, monospace);
      font-size: 0.75rem;
    }
    .summary__session-sep {
      color: var(--tpi-text-secondary);
    }
    .summary__confidence-bar {
      display: flex;
      gap: 0.1875rem;
      height: 1rem;
      margin-bottom: 1rem;
    }
    .summary__confidence-segment {
      min-width: 1.125rem;
      border: 2px solid var(--tpi-primary, #17708f);
      border-radius: 0.25rem;
      transition: width 160ms ease;
    }
    .summary__confidence-segment--attested {
      background: var(--tpi-primary, #17708f);
    }
    .summary__confidence-segment--corroborated {
      background: repeating-linear-gradient(
        135deg,
        var(--tpi-primary, #17708f) 0 0.1875rem,
        transparent 0.1875rem 0.375rem
      );
    }
    .summary__confidence-segment--reported {
      background: transparent;
    }
    .summary__confidence-cards {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      align-items: stretch;
      gap: 0.625rem;
    }
    /* One card per confidence: the mark with its count, the label and what the
       label means. The mark repeats the bar segment above, so the bar is read
       without relying on colour alone (DSH-009). */
    .summary__ckey {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      min-width: 0;
      padding: 0.75rem 0.875rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .summary__ckey:hover {
      background: var(--bg-surface-alt);
    }
    .summary__ckey--active {
      border-color: var(--accent-primary-fill);
      background: color-mix(in srgb, var(--accent-primary-fill) 10%, transparent);
    }
    .summary__ckey:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    .summary__ckey-n {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 1.75rem;
      font-weight: 700;
      line-height: 1;
      font-variant-numeric: tabular-nums;
    }
    .summary__ckey-mark {
      flex: none;
      width: 1.125rem;
      height: 1.125rem;
      border: 2.5px solid var(--tpi-primary);
      border-radius: 50%;
      background: transparent;
    }
    .summary__ckey-mark--attested {
      background: var(--tpi-primary);
    }
    .summary__ckey-mark--corroborated {
      background: linear-gradient(90deg, var(--tpi-primary) 50%, transparent 50%);
    }
    .summary__ckey-t {
      font-weight: 600;
      font-size: 0.8125rem;
    }
    .summary__ckey-d {
      color: var(--tpi-text-secondary);
      font-size: 0.75rem;
      line-height: 1.45;
    }
    .summary__hint {
      margin: 0.75rem 0 0;
      color: var(--tpi-text-secondary);
      font-size: 0.75rem;
    }
    .summary__gaps {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .summary__capturers {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      list-style: none;
      margin: 0;
      padding: 0;
    }
    /* One row per component: a state dot, the name, and the state badge at the
       right; the reported reason, when there is one, on its own line under them. */
    .summary__capturer {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 0.25rem 0.625rem;
      align-items: center;
      padding: 0.75rem 0;
      border-top: 1px solid var(--tpi-border);
    }
    .summary__capturer:first-child {
      border-top: 0;
      padding-top: 0;
    }
    /* The dot repeats the badge's state, so the row is read at a glance without
       relying on colour alone (DSH-009). */
    .summary__capturer-dot {
      width: 0.5625rem;
      height: 0.5625rem;
      flex: none;
      border-radius: 50%;
      background: var(--tpi-success);
    }
    .summary__capturer-dot--down {
      background: var(--tpi-warning);
    }
    .summary__capturer-name {
      font-family: var(--tpi-font-mono, monospace);
      font-size: 0.8125rem;
      font-weight: 500;
      overflow-wrap: anywhere;
    }
    .summary__capturer-reason {
      grid-column: 2 / 4;
      color: var(--tpi-text-secondary);
      font-size: 0.8125rem;
      line-height: 1.45;
    }
    @media (max-width: 48rem) {
      .summary__grid {
        grid-template-columns: minmax(0, 1fr);
      }
      .summary__confidence-cards {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .summary__confidence-segment {
        transition: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidenceSummaryHeaderComponent {
  private readonly i18n = inject(I18nPort);

  /** The summary to present. */
  readonly summary = input.required<EvidenceSummary>();

  /** Active confidence filter of the timeline. */
  readonly confidenceFilter = input<ConfidenceLabel | null>(null);

  /** Emitted when the user clicks a flag, re-emitted for the container. */
  readonly flagClicked = output<EvidenceFlag>();

  /** Emitted when a confidence card toggles the timeline filter. */
  readonly confidenceFilterChanged = output<ConfidenceLabel | null>();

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

  /** Total events represented by the confidence summary. */
  readonly confidenceTotal = computed(() =>
    this.labels.reduce((total, label) => total + this.counts()[label], 0),
  );

  /** Accessible description of the confidence distribution. */
  readonly confidenceBarLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('evidencePanel.summary.confidence.barLabel', {
      attested: this.counts().ATTESTED,
      corroborated: this.counts().CORROBORATED,
      clientReported: this.counts().CLIENT_REPORTED,
    });
  });

  /** Relative width of one confidence segment. */
  confidenceWidth(label: ConfidenceLabel): string {
    const total = this.confidenceTotal();
    return total === 0 ? '0%' : `${(this.counts()[label] / total) * 100}%`;
  }

  /** Localized confidence label. */
  confidenceName(label: ConfidenceLabel): string {
    this.i18n.lang();
    return this.i18n.t(`evidencePanel.confidence.labels.${CONFIDENCE_LABEL_KEYS[label]}`);
  }

  /** Localized confidence explanation. */
  confidenceDescription(label: ConfidenceLabel): string {
    this.i18n.lang();
    return this.i18n.t(`evidencePanel.confidence.explanations.${CONFIDENCE_LABEL_KEYS[label]}`);
  }

  /** Toggles the selected confidence filter off when activated again. */
  onConfidenceSelection(label: ConfidenceLabel, selected: boolean): void {
    this.confidenceFilterChanged.emit(selected ? label : null);
  }

  /**
   * The institutional tone of an anchor status.
   * @param status the anchor status
   * @returns the tone
   */
  anchorTone(status: string): 'success' | 'danger' | 'neutral' {
    return ANCHOR_TONES[status] ?? 'neutral';
  }

  /**
   * The institutional tone of a chain verdict (`OK` / `BREAK`).
   * @param verdict the raw verdict from the wire
   * @returns the tone
   */
  verdictTone(verdict: string): 'success' | 'danger' | 'neutral' {
    return VERDICT_TONES[verdict] ?? 'neutral';
  }

  /**
   * The institutional tone of an assessment session state (CON-301).
   * @param state the raw state from the wire
   * @returns the tone
   */
  sessionStateTone(state: string): 'success' | 'primary' | 'gold' | 'danger' | 'neutral' {
    return SESSION_STATE_TONES[state] ?? 'neutral';
  }

  /**
   * The institutional tone of a capture component state.
   * @param state the raw state from the wire
   * @returns the tone
   */
  capturerTone(state: string): 'success' | 'gold' | 'neutral' {
    return CAPTURER_TONES[state] ?? 'neutral';
  }
}
