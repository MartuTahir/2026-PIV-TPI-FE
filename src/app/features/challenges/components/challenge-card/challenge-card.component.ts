import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ArcadeTone, GenericBadge, GenericButton, GenericCard, GenericIcon } from '@2026-p4-fe/ui';

import { Challenge } from '../../types/challenge-response';
import { MOCK_CHALLENGES } from '../../data-access/challenges.mock';
import { ChallengeDeleteModalComponent } from '../challenge-delete-modal/challenge-delete-modal.component';

/**
 * Presentational card component representing a challenge item.
 * Uses institutional @2026-p4-fe/ui components to match application aesthetics.
 */
@Component({
  selector: 'app-challenge-card',
  standalone: true,
  imports: [
    RouterLink,
    GenericCard,
    GenericBadge,
    GenericButton,
    GenericIcon,
    ChallengeDeleteModalComponent,
  ],
  templateUrl: './challenge-card.component.html',
  styleUrls: ['./challenge-card.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeCardComponent {
  /** Challenge data to display. Defaults to first mock challenge if not provided. */
  readonly challenge = input<Challenge>(MOCK_CHALLENGES[0]);

  /** Output emitted when deletion is confirmed */
  readonly delete = output<Challenge>();

  /** Output emitted when the version history is requested */
  readonly history = output<Challenge>();

  /** State controlling confirmation modal visibility */
  readonly isDeleteModalOpen = signal(false);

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
   * Emits the history request for the current challenge.
   */
  openHistory(): void {
    this.history.emit(this.challenge());
  }

  /**
   * Opens the confirmation dialog for deletion.
   */
  openDeleteModal(): void {
    this.isDeleteModalOpen.set(true);
  }

  /**
   * Closes the confirmation dialog without deleting.
   */
  closeDeleteModal(): void {
    this.isDeleteModalOpen.set(false);
  }

  /**
   * Handles successful deletion from modal and forwards the deleted challenge.
   */
  onDeleteConfirmed(deletedChallenge: Challenge): void {
    this.delete.emit(deletedChallenge);
  }

  /**
   * Confirms the deletion of the challenge and emits the event.
   */
  confirmDelete(): void {
    this.isDeleteModalOpen.set(false);
    this.delete.emit(this.challenge());
  }
}
