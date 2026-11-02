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
  /** Author name the page resolved (or its loading/unidentified text); never the raw id. */
  readonly authorName = input.required<string>();
  /** Heading level inside the page outline; cards sit under the page `h1` and list `h2`. */
  readonly headingLevel = input<2 | 3>(3);
  /** Requests the preview for this challenge from the containing page. */
  readonly previewRequested = output<MarketplaceChallenge>();
  /** Copy flow phase of this challenge; only its own button reacts to it. */
  readonly copyPhase = input<CopyFlowPhase>('idle');
  /** Another challenge is being copied: only one copy runs at a time, so this button waits. */
  readonly copyLocked = input(false);
  /** Requests a copy of this challenge in the page container. */
  readonly copyRequested = output<void>();
  /** Translation key of the challenge type badge. */
  readonly typeKey = computed(() =>
    this.challenge().type === 'PRACTICAL'
      ? 'challengeMarketplace.practical'
      : 'challengeMarketplace.theoretical',
  );
  /** Asks for the copy unless it cannot start now. */
  requestCopy(): void {
    if (this.copying() || this.copyLocked()) return;
    this.copyRequested.emit();
  }

  /** Whether the copy of this card is in flight, so the button shows progress. */
  readonly copying = computed(() => {
    const phase = this.copyPhase();
    return phase === 'requesting' || phase === 'pending';
  });
}
