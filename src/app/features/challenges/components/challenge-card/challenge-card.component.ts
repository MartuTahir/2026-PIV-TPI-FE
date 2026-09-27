import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { ArcadeTone, GenericBadge, GenericButton, GenericCard, GenericIcon } from '@2026-p4-fe/ui';

import { Challenge } from '../../types/challenge-response';
import { MOCK_CHALLENGES } from '../../data-access/challenges.mock';

/**
 * Presentational card component representing a challenge item.
 * Uses institutional @2026-p4-fe/ui components to match application aesthetics.
 */
@Component({
  selector: 'app-challenge-card',
  standalone: true,
  imports: [GenericCard, GenericBadge, GenericButton, GenericIcon],
  templateUrl: './challenge-card.component.html',
  styleUrls: ['./challenge-card.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeCardComponent {
  private readonly router = inject(Router);

  /** Challenge data to display. Defaults to first mock challenge if not provided. */
  readonly challenge = input<Challenge>(MOCK_CHALLENGES[0]);

  /** Tone associated with the challenge difficulty level */
  readonly difficultyTone = computed<ArcadeTone>(() => {
    switch (this.challenge().difficulty) {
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

  /** Tone associated with the challenge type */
  readonly typeTone = computed<ArcadeTone>(() => {
    return this.challenge().type === 'PRACTICAL' ? 'magenta' : 'cyan';
  });

  /** Tone associated with the challenge publication status */
  readonly statusTone = computed<ArcadeTone>(() => {
    switch (this.challenge().status) {
      case 'PUBLISHED':
        return 'green';
      case 'DRAFT':
        return 'gold';
      case 'ARCHIVED':
        return 'neutral';
      default:
        return 'neutral';
    }
  });

  /** User-friendly label for difficulty */
  readonly difficultyLabel = computed<string>(() => {
    switch (this.challenge().difficulty) {
      case 'BASIC':
        return 'Básico';
      case 'MEDIUM':
        return 'Intermedio';
      case 'ADVANCED':
        return 'Avanzado';
      default:
        return this.challenge().difficulty;
    }
  });

  /** User-friendly label for status */
  readonly statusLabel = computed<string>(() => {
    switch (this.challenge().status) {
      case 'PUBLISHED':
        return 'Publicado';
      case 'DRAFT':
        return 'Borrador';
      case 'ARCHIVED':
        return 'Archivado';
      default:
        return this.challenge().status;
    }
  });

  /**
   * Navigates to the challenge detail page.
   */
  onViewDetail(): void {
    void this.router.navigate(['/challenges', this.challenge().id]);
  }
}
