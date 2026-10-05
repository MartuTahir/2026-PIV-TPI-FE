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

  /** The human text of the gap, distinct per status. */
  readonly text = computed(() => {
    const gap = this.gap();
    const range = `${gap.from} y ${gap.to}`;
    return this.isReconciled()
      ? `Hubo un corte entre los eventos ${range}. Los eventos llegaron después.`
      : `Faltan eventos entre los ${range}. Sin explicación registrada.`;
  });
}
