import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { MarketplaceChallenge } from '../../types/challenge-marketplace';
import { CopyFlowPhase } from '../../types/challenge-marketplace-copy';

/**
 * Card of one shared challenge in the marketplace cards view (G09-HU46).
 * Presentational only: it composes `GenericCard`, `GenericTitle`, `GenericBadge`
 * and the copy action with the labels the page already resolved, so it holds no
 * data access or rules — the page owns the copy flow.
 */
@Component({
  selector: 'app-challenge-marketplace-card',
  imports: [
    TPipe,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericSpinner,
    GenericTitle,
  ],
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
  /** Resolved author name; falls back to the challenge authorId when missing. */
  readonly authorName = input<string>();
  /** Display author: resolved author name or raw authorId. */
  readonly displayAuthor = computed(() => this.authorName()?.trim() ?? this.challenge().authorId);
  /** Requests the preview for this challenge from the containing page. */
  readonly previewRequested = output<MarketplaceChallenge>();
  /** Copy flow phase of this challenge; only its own button reacts to it. */
  readonly copyPhase = input<CopyFlowPhase>('idle');
  /** Requests a copy of this challenge in the page container. */
  readonly copyRequested = output<void>();
  /** Translation key of the challenge type badge. */
  readonly typeKey = computed(() =>
    this.challenge().type === 'PRACTICAL'
      ? 'challengeMarketplace.practical'
      : 'challengeMarketplace.theoretical',
  );
  /** Whether the copy of this card is in flight, so the button shows progress. */
  readonly copying = computed(() => {
    const phase = this.copyPhase();
    return phase === 'requesting' || phase === 'pending';
  });
}
