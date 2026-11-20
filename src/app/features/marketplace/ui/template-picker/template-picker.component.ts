import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericOptionCard, GenericOptionCards, ItemKind, Tone } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** One radio card of the type step: a base template, or the type of the offer being edited. */
export interface TemplateCard {
  readonly id: string;
  readonly name: string;
  readonly blurb: string;
  readonly typeLabel: string;
  readonly tone: Tone;
  readonly kind: ItemKind;
  /** Sprite tier of the art: it grows with how strong the template's defaults are. */
  readonly tier: number;
  /** The template cannot be picked, with the reason shown under it. */
  readonly unavailableReason?: string;
}

/** Card colour of each tone, as the kit's option card expects it. */
const TONE_COLOR: Partial<Record<Tone, string>> = {
  primary: 'var(--accent-primary-fill)',
  secondary: 'var(--accent-secondary-fill)',
  gold: 'var(--accent-gold-fill)',
  danger: 'var(--accent-danger-fill)',
};

/**
 * Radio cards to pick what an offer sells (the editor's first step).
 * Presentational: shows the cards with the kit's option cards and emits the
 * picked id. A native radio per card keeps one tab stop and arrow-key
 * navigation; `disabled` locks them all (an offer cannot change its type
 * once published).
 */
@Component({
  selector: 'app-template-picker',
  standalone: true,
  imports: [GenericOptionCards, TPipe],
  template: `
    <generic-option-cards
      name="offer-base-template"
      [label]="'marketplace.misc.templatePicker.aria' | t"
      [options]="options()"
      [value]="selectedId() || undefined"
      (valueChange)="pick($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplatePickerComponent {
  readonly cards = input<TemplateCard[]>([]);
  /** Id of the picked card, or an empty string when none is picked yet. */
  readonly selectedId = input('');
  readonly disabled = input(false);
  readonly templateSelect = output<string>();

  protected readonly options = computed((): GenericOptionCard[] =>
    this.cards().map(card => ({
      value: card.id,
      title: card.name,
      description: card.blurb,
      item: card.kind,
      itemTier: card.tier,
      tag: card.typeLabel,
      tagTone: card.tone,
      color: TONE_COLOR[card.tone] ?? TONE_COLOR.primary,
      disabled: this.disabled() || !!card.unavailableReason,
      disabledReason: card.unavailableReason,
    })),
  );

  protected pick(id: string | undefined): void {
    if (id) {
      this.templateSelect.emit(id);
    }
  }
}
