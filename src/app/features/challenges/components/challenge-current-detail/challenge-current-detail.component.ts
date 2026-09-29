import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { ArcadeTone, GenericBadge, GenericCard, GenericIcon } from '@2026-p4-fe/ui';

import { ChallengeDifficulty, ChallengeVersion } from '../../types/challenge-response';

/**
 * Read-only view of the current (latest) challenge definition.
 * Mirrors the visual language of challenge-card without mutation actions.
 */
@Component({
  selector: 'app-challenge-current-detail',
  standalone: true,
  imports: [GenericCard, GenericBadge, GenericIcon],
  templateUrl: './challenge-current-detail.component.html',
  styleUrls: ['./challenge-current-detail.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeCurrentDetailComponent {
  /** Latest version to display as current data. */
  readonly version = input.required<ChallengeVersion>();

  /** Tone associated with the difficulty level (same mapping as challenge-card). */
  readonly difficultyTone = computed<ArcadeTone>(() => {
    switch (this.version().difficulty) {
      case 'BASIC':
        return 'green';
      case 'MEDIUM':
        return 'gold';
      case 'ADVANCED':
        return 'red';
      default:
        return 'neutral';
    }
  });

  /** User-friendly label for difficulty. */
  readonly difficultyLabel = computed<string>(() => {
    const difficulty: ChallengeDifficulty = this.version().difficulty;
    switch (difficulty) {
      case 'BASIC':
        return 'Básico';
      case 'MEDIUM':
        return 'Intermedio';
      case 'ADVANCED':
        return 'Avanzado';
      default:
        return difficulty;
    }
  });
}
