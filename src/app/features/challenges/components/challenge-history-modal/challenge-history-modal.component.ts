import { HttpResourceRef } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericModal,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge, ChallengeVersion } from '../../types/challenge-response';
import { ChallengeCurrentDetailComponent } from '../challenge-current-detail/challenge-current-detail.component';
import { ChallengeVersionHistoryComponent } from '../challenge-version-history/challenge-version-history.component';

/**
 * Modal dialog showing the version history of a challenge.
 * Displays current data on top and the v1/v2 list below, with catalog-like
 * loading, error with retry, and empty states. No mock fallback.
 */
@Component({
  selector: 'app-challenge-history-modal',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericModal,
    GenericSpinner,
    ChallengeCurrentDetailComponent,
    ChallengeVersionHistoryComponent,
  ],
  templateUrl: './challenge-history-modal.component.html',
  styleUrls: ['./challenge-history-modal.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeHistoryModalComponent {
  private readonly challengesService = inject(ChallengesService);

  /** Challenge whose history is displayed. Null when no selection. */
  readonly challenge = input<Challenge | null>(null);

  /** Controls modal visibility (two-way signal model). */
  readonly open = model(false);

  /** Emitted when the modal is closed. */
  readonly closed = output<void>();

  /** Reactive versions history refetching whenever the selected challenge id changes. */
  readonly versionsResource: HttpResourceRef<ChallengeVersion[] | undefined> =
    this.challengesService.getChallengeVersionsResource(() => this.challenge()?.id);

  /** Versions resolved from the resource, defaulting to an empty list. */
  readonly versions = computed<ChallengeVersion[]>(() => this.versionsResource.value() ?? []);

  /** Loading flag mirrored from the versions resource. */
  readonly isLoading = computed<boolean>(() => this.versionsResource.isLoading());

  /** Error flag mirrored from the versions resource. */
  readonly hasError = computed<boolean>(() => this.versionsResource.error() !== undefined);

  /** Latest version displayed as current data. */
  readonly latestVersion = computed<ChallengeVersion | undefined>(() => {
    const sorted = [...this.versions()].sort((a, b) => b.versionNumber - a.versionNumber);
    return sorted[0];
  });

  constructor() {
    effect(() => {
      if (this.open() && this.challenge()?.id) {
        this.versionsResource.reload();
      }
    });
  }

  /**
   * Closes the modal and notifies the container.
   */
  onClose(): void {
    this.open.set(false);
    this.closed.emit();
  }

  /**
   * Retries the versions request after an error.
   */
  onRetry(): void {
    this.versionsResource.reload();
  }
}
