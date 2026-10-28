import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { GenericBadge, GenericItemIcon, ItemIconVariant, ItemKind } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ItemType } from '../../data-access/catalog-manage.models';
import { ChestStudentPrize, formatProbability } from '../../data-access/chest.models';
import { chestRarityClass, chestRarityTone } from '../chest-rarity/chest-rarity';

const ITEM_TYPE_KINDS: Record<ItemType, ItemKind> = {
  SHIELD: 'shield',
  BOOST_XP: 'xp-boost',
  BOOST_COINS: 'coins-boost',
  LIFE: 'heart',
};

/**
 * Presentational component displaying a single potential prize inside the chest details view.
 */
@Component({
  selector: 'app-chest-prize-card',
  imports: [GenericBadge, GenericItemIcon, TPipe],
  template: `
    <div [class]="'prize-card ' + rarityClass()">
      <generic-item-icon
        [kind]="itemKind()"
        [size]="48"
        [tier]="prize().iconShape ?? 1"
        [variant]="iconVariant()"
      />

      <div class="prize-text">
        <div class="prize-header">
          <span class="prize-name" [title]="prize().name">{{ prize().name }}</span>
          <generic-badge size="sm" appearance="soft" [tone]="tone()">
            {{ 'marketplace.chests.rarity.' + prize().rarity | t }}
          </generic-badge>
        </div>
        @if (prize().description) {
          <span class="prize-desc" [title]="prize().description">{{ prize().description }}</span>
        }
      </div>

      <div class="prize-chance-box">
        @if (showProbability() && hasProbability()) {
          <span class="chance">{{ formattedProbability() }}</span>
        } @else {
          <span
            class="chance-hidden"
            [title]="'marketplace.chests.student.probabilitiesHiddenHint' | t"
          >
            {{ 'marketplace.chests.student.probabilitiesHidden' | t }}
          </span>
        }
      </div>
    </div>
  `,
  styleUrl: './chest-prize-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestPrizeCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly prize = input.required<ChestStudentPrize>();
  readonly showProbability = input(true);

  protected readonly tone = computed(() => chestRarityTone(this.prize().rarity));
  protected readonly rarityClass = computed(() => chestRarityClass(this.prize().rarity));
  protected readonly itemKind = computed<ItemKind>(
    () => ITEM_TYPE_KINDS[this.prize().itemType] ?? 'shield',
  );
  protected readonly iconVariant = computed<ItemIconVariant>(() => {
    const v = this.prize().iconVariant;
    return (v as ItemIconVariant) || 'default';
  });
  protected readonly hasProbability = computed(
    () => this.prize().probability !== null && this.prize().probability !== undefined,
  );
  protected readonly formattedProbability = computed(() =>
    formatProbability(this.prize().probability, this.i18n.locale()),
  );
}
