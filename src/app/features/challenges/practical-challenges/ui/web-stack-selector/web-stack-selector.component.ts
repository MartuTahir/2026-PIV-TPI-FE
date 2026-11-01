import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericOptionCard, GenericOptionCards } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { WebStackOption } from '../../data-access/technology-selection.models';

/**
 * Value of the card that clears the choice. The backend never publishes a stack id shaped like
 * this, so it cannot collide with one; {@link WebStackSelectorComponent.pick} turns it back into
 * null.
 */
export const NO_STACK_VALUE = '__no_stack__';

/** Distinguishes the ids of the selectors on one page; two of them would share ids and radios. */
let nextInstance = 0;

/**
 * Web stacks the platform offers for the backend of a practical challenge: one radio card per
 * stack, with the technology, its framework and its persistence, and one card that clears the
 * choice because the stack is optional. The backend decides which ones are available; an
 * unavailable stack keeps its place, disabled, with the reason it gave. Presentational: the host
 * reads the catalog and keeps the choice.
 */
@Component({
  selector: 'app-web-stack-selector',
  imports: [GenericOptionCards, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="stack" [attr.aria-labelledby]="titleId">
      <h3 class="title" [id]="titleId">{{ 'webStackSelector.legend' | t }}</h3>
      <p class="hint">{{ 'webStackSelector.hint' | t }}</p>
      <generic-option-cards
        [name]="groupName"
        density="compact"
        [label]="'webStackSelector.legend' | t"
        [options]="options()"
        [value]="value() ?? noStackValue"
        (valueChange)="pick($event)"
      />
    </section>
  `,
  styles: `
    :host {
      display: block;
      margin-top: var(--space-3);
    }
    .stack {
      display: grid;
      gap: var(--space-2);
      min-width: 0;
    }
    .title,
    .hint {
      margin: 0;
    }
    .title {
      color: var(--tpi-text);
      font-size: var(--fs-body);
      font-weight: 600;
    }
    .hint {
      color: var(--tpi-text-secondary);
    }
  `,
})
export class WebStackSelectorComponent {
  readonly stacks = input.required<readonly WebStackOption[]>();
  /** Id of the stack currently chosen, or null when none is. */
  readonly value = input<string | null>(null);
  readonly disabled = input(false);
  /** The chosen stack, or null when the author cleared it with the "no specific stack" card. */
  readonly chosen = output<string | null>();
  private readonly i18n = inject(I18nPort);
  private readonly instance = nextInstance++;
  protected readonly titleId = `web-stack-title-${this.instance}`;
  protected readonly groupName = `web-stack-${this.instance}`;
  protected readonly noStackValue = NO_STACK_VALUE;

  protected readonly options = computed((): GenericOptionCard[] => {
    this.i18n.lang();
    return [
      {
        value: NO_STACK_VALUE,
        title: this.i18n.t('webStackSelector.noStack'),
        description: this.i18n.t('webStackSelector.noStackDescription'),
        disabled: this.disabled(),
      },
      ...this.stacks().map(stack => ({
        value: stack.id,
        title: stack.technology,
        description: this.summaryOf(stack),
        disabled: !stack.available || this.disabled(),
        disabledReason: stack.available ? undefined : this.reasonOf(stack),
      })),
    ];
  });

  protected pick(id: string | undefined): void {
    if (id === NO_STACK_VALUE) {
      this.chosen.emit(null);
      return;
    }
    if (id) this.chosen.emit(id);
  }

  /** Framework and persistence of the stack, as one line the author can compare. */
  private summaryOf(stack: WebStackOption): string {
    const persistence = stack.persistence
      ? this.i18n.t('webStackSelector.persistence', { persistence: stack.persistence })
      : this.i18n.t('webStackSelector.noPersistence');
    return [
      ...(stack.framework
        ? [this.i18n.t('webStackSelector.framework', { framework: stack.framework })]
        : []),
      persistence,
    ].join(' · ');
  }

  /**
   * Why the platform does not offer the stack. The backend sends a code, so it is translated here;
   * a code this screen does not know yet reads as a generic "not available now".
   */
  private reasonOf(stack: WebStackOption): string {
    const code = stack.reasonCode;
    if (!code) return this.i18n.t('webStackSelector.notOffered');
    const key = `webStackSelector.reasons.${code}`;
    return this.i18n.has(key) ? this.i18n.t(key) : this.i18n.t('webStackSelector.unavailable');
  }
}
