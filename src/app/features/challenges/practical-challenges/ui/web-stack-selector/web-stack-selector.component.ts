import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericOptionCard, GenericOptionCards } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { WebStackOption } from '../../data-access/technology-selection.models';

/**
 * Web stacks the platform offers for the backend of a practical challenge: one radio card per
 * stack, with the technology, its framework and its persistence. The backend decides which ones
 * are available; an unavailable stack keeps its place, disabled, with the reason the backend gave.
 * Presentational: the host reads the catalog and keeps the choice.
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
        name="web-stack"
        density="compact"
        [label]="'webStackSelector.legend' | t"
        [options]="options()"
        [value]="value() ?? undefined"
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
  readonly chosen = output<string>();
  private readonly i18n = inject(I18nPort);
  protected readonly titleId = 'web-stack-title';

  protected readonly options = computed((): GenericOptionCard[] => {
    this.i18n.lang();
    return this.stacks().map(stack => ({
      value: stack.id,
      title: stack.technology,
      description: this.summaryOf(stack),
      disabled: !stack.available || this.disabled(),
      disabledReason: stack.available ? undefined : this.reasonOf(stack),
    }));
  });

  protected pick(id: string | undefined): void {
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

  /** Why the platform does not offer the stack, in the backend's words, or its own. */
  private reasonOf(stack: WebStackOption): string {
    return stack.reason ?? this.i18n.t('webStackSelector.notOffered');
  }
}
