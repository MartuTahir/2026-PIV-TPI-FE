import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { EvidenceGap } from '../../evidence-panel.models';

/**
 * Presents a gap as an explicit block (DSH-003). A reconciled gap is information,
 * not a problem, and it is told apart by text, never by colour alone (DSH-009).
 */
@Component({
  selector: 'app-evidence-gap-block',
  template: `
    <article class="gap" [class.gap--reconciled]="isReconciled()" [attr.aria-label]="text()">
      <span class="gap__icon" aria-hidden="true">{{ isReconciled() ? '↺' : '⚠' }}</span>
      <p class="gap__text">{{ text() }}</p>
    </article>
  `,
  styles: `
    .gap {
      display: flex;
      gap: 0.5rem;
      align-items: flex-start;
      padding: 0.5rem 0.75rem;
      border-left: 3px solid var(--tpi-border, #e5e7eb);
      background: var(--tpi-surface, #ffffff);
      color: var(--tpi-text-secondary, #4b5563);
    }
    .gap--reconciled {
      border-left-style: dashed;
    }
    .gap__text {
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidenceGapBlockComponent {
  /** The gap to present. */
  readonly gap = input.required<EvidenceGap>();

  /** Whether the gap was reconciled by a later arrival. */
  readonly isReconciled = computed(() => this.gap().status === 'RECONCILED');

  /** Whether the gap is a silence (HEARTBEAT_GAP) rather than a missing sequence. */
  readonly isSilence = computed(() => this.gap().kind === 'HEARTBEAT_GAP');

  /**
   * The human text of the gap, distinct per status and per kind.
   *
   * A silence carries no sequence range: the backend reports `from`/`to` as 0 and
   * the two instants in `fromAt`/`toAt`, so naming "between 0 and 0" would be
   * wrong. A sequence gap is named by its missing sequence range.
   */
  readonly text = computed(() => {
    const gap = this.gap();
    const reconciled = this.isReconciled();
    if (this.isSilence()) {
      const range = `${gap.fromAt ?? '?'} y ${gap.toAt ?? '?'}`;
      return reconciled
        ? `Hubo una interrupción de señales entre ${range}. Los eventos llegaron después.`
        : `Faltan señales entre ${range}. Sin explicación registrada.`;
    }
    const range = `${gap.from} y ${gap.to}`;
    return reconciled
      ? `Hubo un corte entre los eventos ${range}. Los eventos llegaron después.`
      : `Faltan eventos entre los ${range}. Sin explicación registrada.`;
  });
}
