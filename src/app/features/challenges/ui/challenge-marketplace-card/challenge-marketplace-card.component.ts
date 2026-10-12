import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { MarketplaceChallenge } from '../../types/challenge-marketplace';

/**
 * Card of one shared challenge in the marketplace cards view (G09-HU46).
 * Presentational only: it composes `GenericCard`, `GenericTitle` and `GenericBadge`
 * with the labels the page already resolved, so it holds no data access or rules.
 */
@Component({
  selector: 'app-challenge-marketplace-card',
  imports: [TPipe, GenericBadge, GenericButton, GenericCard, GenericTitle],
  templateUrl: './challenge-marketplace-card.component.html',
  styleUrl: './challenge-marketplace-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeMarketplaceCardComponent {
  /** Shared challenge to present. */
  readonly challenge = input.required<MarketplaceChallenge>();
  /** Translated difficulty label. */
  readonly difficultyLabel = input.required<string>();
  /** Publication date already formatted for the active language. */
  readonly sharedAtText = input.required<string>();
  /** Heading level inside the page outline; cards sit under the page `h1` and list `h2`. */
  readonly headingLevel = input<2 | 3>(3);
  /** Requests the preview for this challenge from the containing page. */
  readonly previewRequested = output<MarketplaceChallenge>();
  /** Translation key of the challenge type badge. */
  readonly typeKey = computed(() =>
    this.challenge().type === 'PRACTICAL'
      ? 'challengeMarketplace.practical'
      : 'challengeMarketplace.theoretical',
  );
}
