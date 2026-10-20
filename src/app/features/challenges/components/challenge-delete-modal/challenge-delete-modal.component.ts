import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import { GenericConfirmModal } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge } from '../../types/challenge-response';
import { challengeErrorMessage } from '../../data-access/challenge-error-message';

/**
 * Confirmation for archiving a challenge (the catalog's "remove" action).
 *
 * The engine has no delete: it moves the challenge to ARCHIVED through
 * PATCH /api/engine-challenge/challenges/{id}/estado, and no transition leaves
 * that state. The dialog is a destructive `GenericConfirmModal`; it closes as soon
 * as the teacher confirms, so the request runs afterwards and its outcome is
 * reported through `deleted` or `failed` for the host page to announce.
 */
@Component({
  selector: 'app-challenge-delete-modal',
  standalone: true,
  imports: [GenericConfirmModal, TPipe],
  templateUrl: './challenge-delete-modal.component.html',
  styleUrl: './challenge-delete-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDeleteModalComponent {
  private readonly challengesService = inject(ChallengesService);
  private readonly i18n = inject(I18nPort);

  /** Controls dialog visibility (two-way signal model). */
  readonly open = model(false);

  /** Unique identifier of the challenge being archived. */
  readonly challengeId = input<string>('');

  /** Title of the challenge being archived, named in the question. */
  readonly challengeTitle = input<string>('');

  /** Emitted with the engine response once the challenge is archived. */
  readonly deleted = output<Challenge>();

  /** Emitted when the teacher confirms, right before the archive request starts. */
  readonly confirmed = output<void>();

  /** Emitted when the teacher cancels the dialog. */
  readonly cancelled = output<void>();

  /** Emitted with a readable message when the archive request fails. */
  readonly failed = output<string>();

  /** Archive request in flight; a second confirmation is ignored meanwhile. */
  readonly isDeleting = signal(false);

  onCancel(): void {
    this.cancelled.emit();
  }

  onConfirm(): void {
    if (this.isDeleting()) {
      return;
    }
    const id = this.challengeId();
    if (!id) {
      this.failed.emit(this.i18n.t('challengeForm.errors.invalidId'));
      return;
    }

    this.isDeleting.set(true);
    this.confirmed.emit();

    this.challengesService.updateChallengeStatus(id, 'ARCHIVED').subscribe({
      next: updatedChallenge => {
        this.isDeleting.set(false);
        this.deleted.emit(updatedChallenge);
      },
      error: (err: unknown) => {
        this.isDeleting.set(false);
        this.failed.emit(challengeErrorMessage(err, this.i18n.t('challengeForm.errors.delete')));
      },
    });
  }
}
