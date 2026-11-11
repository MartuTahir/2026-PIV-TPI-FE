import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { evidenceFlagReasons } from '../../data-access/evidence-flag-reasons';
import { evidenceReviewSignalTone } from '../../data-access/evidence-review-signals';
import { EvidenceFlag } from '../../evidence-panel.models';

const I18N = 'evidencePanel.charts.reviewSignals';

/**
 * A slim notice in the summary: how many signals are worth a look and of which kinds, with a way to the trail
 * filtered to the flagged events. The reason of each one lives in the detail of its own event. It never accuses.
 */
@Component({
  selector: 'app-evidence-flag-notice',
  imports: [GenericButton, GenericCallout, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (reasons().length > 0) {
      <generic-callout [tone]="tone()" [title]="i18n + '.priority.' + tone() | t">
        <div class="notice">
          <p>
            {{ 'evidencePanel.flagNotice.summary' | t: { count: reasons().length } }}
            <span class="notice__types">{{ typesText() }}</span>
          </p>
          <generic-button variant="secondary" size="sm" (click)="flaggedRequested.emit()">
            {{ 'evidencePanel.flagNotice.viewFlagged' | t }}
          </generic-button>
        </div>
      </generic-callout>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .notice {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-4);
      align-items: center;
      justify-content: space-between;
    }
    p {
      margin: 0;
      max-width: 75ch;
      overflow-wrap: anywhere;
    }
    .notice__types {
      display: block;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
  `,
})
export class EvidenceFlagNoticeComponent {
  readonly flags = input<readonly EvidenceFlag[]>([]);
  /** The professor asks to see only the events that carry a signal. */
  readonly flaggedRequested = output<void>();
  protected readonly i18n = I18N;

  /** Only behavior worth a look; integrity and technical notes never raise the notice. */
  readonly reasons = computed(() =>
    evidenceFlagReasons(this.flags()).filter(reason => reason.category === 'REVIEW_SIGNAL'),
  );
  readonly tone = computed(() => evidenceReviewSignalTone(this.reasons().length));
  private readonly i18nPort = inject(I18nPort);

  /** The kinds of signal with how many of each: "Pegado grande ×3, Cambios sin edición". */
  readonly typesText = computed(() => {
    this.i18nPort.lang();
    const counts = new Map<string, number>();
    for (const reason of this.reasons()) {
      const name = reason.verbatimTitle ?? this.i18nPort.t(reason.titleKey);
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts].map(([name, count]) => (count > 1 ? `${name} ×${count}` : name)).join(' · ');
  });
}
