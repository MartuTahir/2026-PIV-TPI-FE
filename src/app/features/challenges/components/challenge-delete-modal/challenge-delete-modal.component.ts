import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { GenericButton, GenericModal } from '@2026-p4-fe/ui';

/**
 * Confirmation modal dialog for deleting a challenge.
 * Uses institutional @2026-p4-fe/ui components.
 */
@Component({
  selector: 'app-challenge-delete-modal',
  standalone: true,
  imports: [GenericModal, GenericButton],
  templateUrl: './challenge-delete-modal.component.html',
  styleUrl: './challenge-delete-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDeleteModalComponent {
  /** Controls modal visibility (two-way signal model) */
  readonly open = model(false);

  /** Title of the challenge being deleted */
  readonly challengeTitle = input<string>('');

  /** Emitted when the user confirms deletion */
  readonly confirmed = output<void>();

  /** Emitted when the user cancels the modal */
  readonly cancelled = output<void>();

  onCancel(): void {
    this.open.set(false);
    this.cancelled.emit();
  }

  onConfirm(): void {
    this.open.set(false);
    this.confirmed.emit();
  }
}
