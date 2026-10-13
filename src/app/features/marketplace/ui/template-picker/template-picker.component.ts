import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericItemIcon, ItemKind, Tone } from '@2026-p4-fe/ui';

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
}

/**
 * Radio cards to pick what an offer sells (the editor's first step).
 * Presentational: shows the cards and emits the picked id. A native radio per
 * card keeps one tab stop and arrow-key navigation; `disabled` locks them all
 * (an offer cannot change its type once published).
 */
@Component({
  selector: 'app-template-picker',
  standalone: true,
  imports: [GenericBadge, GenericItemIcon, TPipe],
  template: `
    <div
      class="tpi-tpl-grid grid"
      role="radiogroup"
      [attr.aria-label]="'marketplace.misc.templatePicker.aria' | t"
    >
      @for (card of cards(); track card.id) {
        <label class="tpi-tpl-card" [class]="'tone-' + card.tone">
          <input
            type="radio"
            name="offer-base-template"
            [value]="card.id"
            [checked]="selectedId() === card.id"
            [disabled]="disabled()"
            (change)="templateSelect.emit(card.id)"
          />
          <generic-item-icon [kind]="card.kind" [tier]="card.tier" [size]="44" />
          <span class="tpi-tpl-name">{{ card.name }}</span>
          <span class="tpi-tpl-blurb">{{ card.blurb }}</span>
          <generic-badge size="sm" [tone]="card.tone">{{ card.typeLabel }}</generic-badge>
        </label>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .grid {
      /* Every row as tall as the tallest card, so cards with a shorter blurb keep the same size. */
      grid-auto-rows: 1fr;
    }

    .tpi-tpl-card {
      --offer: var(--accent-primary-fill);
    }

    .tpi-tpl-card.tone-secondary {
      --offer: var(--accent-secondary-fill);
    }

    .tpi-tpl-card.tone-gold {
      --offer: var(--accent-gold-fill);
    }

    .tpi-tpl-card.tone-danger {
      --offer: var(--accent-danger-fill);
    }

    .tpi-tpl-card generic-badge {
      /* The badge sits at the foot of every card, whatever the blurb length. */
      margin-top: auto;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplatePickerComponent {
  readonly cards = input<TemplateCard[]>([]);
  /** Id of the picked card, or an empty string when none is picked yet. */
  readonly selectedId = input('');
  readonly disabled = input(false);
  readonly templateSelect = output<string>();
}
