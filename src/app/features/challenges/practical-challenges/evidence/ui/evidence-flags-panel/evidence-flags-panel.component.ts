import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import { GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { EvidenceFlag } from '../../evidence-panel.models';

/** Translation key suffixes for known flag codes (CON-501). */
const FLAG_LABEL_KEYS: Readonly<Record<string, string>> = {
  CHAIN_BREAK: 'chainBreak',
  UNEXPLAINED_GAP: 'unexplainedGap',
  PUSH_WITHOUT_TELEMETRY: 'pushWithoutTelemetry',
  PASTE_BURST_VS_AI: 'pasteBurstVsAi',
  CLOCK_SKEW: 'clockSkew',
  UNEXPLAINED_DIFF_LINES: 'unexplainedDiffLines',
  IMAGE_DIGEST_MISMATCH: 'imageDigestMismatch',
  DEVICE_CHANGED: 'deviceChanged',
  EGRESS_BLOCKED: 'egressBlocked',
};

/**
 * Presents the flags of an attempt (DSH-005). It states once that flags prompt
 * review and are not findings, and it never shows a score or a verdict (TML-020).
 */
@Component({
  selector: 'app-evidence-flags-panel',
  imports: [GenericButton, GenericEmptyState, TPipe],
  template: `
    <section class="flags" [attr.aria-label]="'evidencePanel.flags.ariaLabel' | t">
      <p class="flags__notice" role="note">
        {{ 'evidencePanel.flags.notice' | t }}
      </p>
      @if (flags().length === 0) {
        <generic-empty-state
          [title]="'evidencePanel.flags.empty.title' | t"
          [description]="'evidencePanel.flags.empty.description' | t"
        />
      } @else {
        <ul class="flags__list">
          @for (flag of flags(); track flag.code + flag.severity) {
            <li class="flags__item">
              <generic-button
                variant="ghost"
                size="sm"
                [attr.aria-label]="evidenceAriaLabel(flag.code)"
                (click)="onFlagClick(flag)"
              >
                <span class="flags__code">{{ flag.code }}</span>
                <span class="flags__text">{{ label(flag.code) }}</span>
                <span class="flags__severity">{{ flag.severity }}</span>
              </generic-button>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .flags__notice {
      margin: 0 0 0.5rem;
      color: var(--tpi-text-secondary, #4b5563);
      font-size: 0.8125rem;
    }
    .flags__list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }
    .flags__item {
      display: flex;
    }
    .flags__code {
      font-family: var(--tpi-font-mono, monospace);
      font-weight: 600;
    }
    .flags__severity {
      margin-left: auto;
      color: var(--tpi-text-secondary, #4b5563);
      font-size: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidenceFlagsPanelComponent {
  private readonly i18n = inject(I18nPort);

  /** The flags to present. */
  readonly flags = input.required<readonly EvidenceFlag[]>();

  /** Emitted when the user clicks a flag, so the container can scroll to the evidence. */
  readonly flagClicked = output<EvidenceFlag>();

  /**
   * The human text of a flag code, or the code verbatim when it is unknown
   * (CON-501).
   * @param code the flag code
   * @returns the text to show
   */
  label(code: string): string {
    const key = FLAG_LABEL_KEYS[code];
    return key ? this.i18n.t(`evidencePanel.flags.labels.${key}`) : code;
  }

  /** Accessible label for opening the evidence associated with a flag. */
  evidenceAriaLabel(code: string): string {
    return this.i18n.t('evidencePanel.flags.viewEvidence', { label: this.label(code) });
  }

  /**
   * Emits the clicked flag.
   * @param flag the flag that was clicked
   */
  onFlagClick(flag: EvidenceFlag): void {
    this.flagClicked.emit(flag);
  }
}
