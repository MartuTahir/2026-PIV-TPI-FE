import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericProgress, type GenericProgressStackItem } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { BreakdownPart } from '../../data-access/evidence-ai-profile-view';

/**
 * One stacked horizontal bar with its legend: a titled breakdown of a total into parts. A part
 * with no amount is left out of the bar and of the legend; with nothing to show the block hides.
 */
@Component({
  selector: 'app-evidence-ai-breakdown',
  imports: [GenericBadge, GenericProgress],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible().length > 0) {
      <section class="breakdown" [attr.aria-label]="heading()">
        <h5 class="breakdown__title">{{ heading() }}</h5>
        <generic-progress [stack]="stack()" [ariaLabel]="heading()" size="md" />
        <ul class="breakdown__legend">
          @for (part of visible(); track part.key) {
            <li [attr.data-part]="part.key">
              <generic-badge [tone]="part.tone" size="sm">
                {{ labelOf(part) }}: {{ part.value }}
              </generic-badge>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .breakdown {
      display: grid;
      gap: var(--space-2);
    }
    .breakdown__title {
      margin: 0;
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
    }
    .breakdown__legend {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
  `,
})
export class EvidenceAiBreakdownComponent {
  private readonly i18n = inject(I18nPort);

  /** Name of the breakdown, also the accessible name of the bar. */
  readonly heading = input.required<string>();
  /** The parts of the total, in the order of the bar. */
  readonly parts = input.required<readonly BreakdownPart[]>();

  readonly visible = computed(() => this.parts().filter(part => part.value > 0));

  readonly stack = computed<GenericProgressStackItem[]>(() => {
    this.i18n.lang();
    return this.visible().map(part => ({
      value: part.value,
      tone: part.tone,
      label: this.i18n.t(part.labelKey),
    }));
  });

  labelOf(part: BreakdownPart): string {
    this.i18n.lang();
    return this.i18n.t(part.labelKey);
  }
}
