import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { GenericButton, GenericCallout, GenericModal } from '@2026-p4-fe/ui';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge } from '../../types/challenge-response';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

/**
 * Confirmation modal dialog for deleting a challenge.
 * Uses institutional @2026-p4-fe/ui components.
 * Performs a PATCH /api/engine-challenge/challenges/{id}/estado with status 'ARCHIVED'.
 */
@Component({
  selector: 'app-challenge-delete-modal',
  standalone: true,
  imports: [OverlayFocusDirective, GenericModal, GenericButton, GenericCallout],
  templateUrl: './challenge-delete-modal.component.html',
  styleUrl: './challenge-delete-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDeleteModalComponent {
  private readonly challengesService = inject(ChallengesService);

  /** Controls modal visibility (two-way signal model) */
  readonly open = model(false);

  /** Unique identifier of the challenge being deleted */
  readonly challengeId = input<string>('');

  /** Title of the challenge being deleted */
  readonly challengeTitle = input<string>('');

  /** Emitted when the challenge is successfully deleted/archived with the backend response */
  readonly deleted = output<Challenge>();

  /** Emitted when deletion is confirmed */
  readonly confirmed = output<void>();

  /** Emitted when the user cancels the modal */
  readonly cancelled = output<void>();

  /** Deletion in progress state */
  readonly isDeleting = signal(false);

  /** Error message if backend request fails */
  readonly errorMessage = signal<string | null>(null);

  onCancel(): void {
    if (this.isDeleting()) {
      return;
    }
    this.errorMessage.set(null);
    this.open.set(false);
    this.cancelled.emit();
  }

  onConfirm(): void {
    const id = this.challengeId();
    if (!id) {
      this.errorMessage.set('Identificador de desafío no válido.');
      return;
    }

    this.isDeleting.set(true);
    this.errorMessage.set(null);

    this.challengesService.updateChallengeStatus(id, 'ARCHIVED').subscribe({
      next: updatedChallenge => {
        this.isDeleting.set(false);
        this.errorMessage.set(null);
        this.open.set(false);
        this.confirmed.emit();
        this.deleted.emit(updatedChallenge);
      },
      error: (err: unknown) => {
        this.isDeleting.set(false);
        let detail = 'Ocurrió un error al intentar eliminar el desafío. Por favor, reintentá.';
        if (err && typeof err === 'object' && 'error' in err) {
          const httpError = err as { error?: unknown };
          if (httpError.error && typeof httpError.error === 'object') {
            const body = httpError.error as Record<string, unknown>;
            if (typeof body['detail'] === 'string') {
              detail = body['detail'];
            } else if (typeof body['message'] === 'string') {
              detail = body['message'];
            }
          }
        }
        this.errorMessage.set(detail);
      },
    });
  }
}
