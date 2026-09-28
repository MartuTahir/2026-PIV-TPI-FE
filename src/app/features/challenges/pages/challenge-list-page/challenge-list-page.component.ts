import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge } from '../../types/challenge-response';
import { ChallengeFilters, DEFAULT_CHALLENGE_FILTERS } from '../../types/challenge-filters';
import { ChallengeCardComponent } from '../../components/challenge-card/challenge-card.component';
import { ChallengeCreateModalComponent } from '../../components/challenge-create-modal/challenge-create-modal.component';
import { ChallengeFilteringComponent } from '../../components/challenge-filtering/challenge-filtering.component';
import { ChallengeHistoryModalComponent } from '../../components/challenge-history-modal/challenge-history-modal.component';

@Component({
  selector: 'app-challenge-list-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericEmptyState,
    GenericCallout,
    GenericButton,
    GenericSpinner,
    ChallengeCardComponent,
    ChallengeFilteringComponent,
    ChallengeCreateModalComponent,
    ChallengeHistoryModalComponent,
  ],
  templateUrl: './challenge-list-page.component.html',
  styleUrls: ['./challenge-list-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeListPageComponent {
  private readonly service = inject(ChallengesService);
  private readonly router = inject(Router);

  readonly itemsResource = this.service.items;

  /** Controls challenge creation modal visibility */
  readonly isCreateModalOpen = signal(false);

  /** Challenge selected to display its version history. Null when the modal is closed. */
  readonly selectedHistoryChallenge = signal<Challenge | null>(null);

  /** Controls version history modal visibility */
  readonly isHistoryModalOpen = signal(false);

  /** Active filters for searching and filtering challenges */
  readonly activeFilters = signal<ChallengeFilters>(DEFAULT_CHALLENGE_FILTERS);

  /** Active challenges returned by Motor. */
  readonly currentChallenges = computed<Challenge[]>(() =>
    this.itemsResource.error() ? [] : (this.itemsResource.value()?.content ?? []),
  );

  /** Pagination data returned by Motor. */
  readonly paginationInfo = computed(() => {
    const response = this.itemsResource.error() ? undefined : this.itemsResource.value();
    return {
      page: response?.page ?? 0,
      totalElements: response?.totalElements ?? 0,
      totalPages: response?.totalPages ?? 0,
    };
  });

  /** Dynamically filtered challenges based on active criteria */
  readonly filteredChallenges = computed(() => {
    const filters = this.activeFilters();
    const query = filters.search.trim().toLowerCase();

    return this.currentChallenges().filter(challenge => {
      // 1. Text search
      if (
        query &&
        !challenge.title.toLowerCase().includes(query) &&
        !challenge.description.toLowerCase().includes(query)
      ) {
        return false;
      }

      // 2. Type filter
      if (filters.type !== 'ALL' && challenge.type !== filters.type) {
        return false;
      }

      // 3. Difficulty filter
      if (filters.difficulty !== 'ALL' && challenge.difficulty !== filters.difficulty) {
        return false;
      }

      // 4. Status filter
      if (filters.status !== 'ALL' && challenge.status !== filters.status) {
        return false;
      }

      // 5. Mandatory only filter
      if (filters.mandatoryOnly && !challenge.mandatory) {
        return false;
      }

      return true;
    });
  });

  /**
   * Updates current filter state received from the filter component.
   */
  onFiltersChange(filters: ChallengeFilters): void {
    this.activeFilters.set(filters);
  }

  /**
   * Opens the challenge creation modal.
   */
  openCreateModal(): void {
    this.isCreateModalOpen.set(true);
  }

  /** Opens the authoring page for the created challenge type. */
  onChallengeCreated(newChallenge: Challenge): void {
    this.isCreateModalOpen.set(false);
    this.itemsResource.reload();
    if (newChallenge.type === 'PRACTICAL') {
      void this.router.navigate(['/challenges/practical/authoring'], {
        queryParams: { challengeId: newChallenge.id, difficulty: newChallenge.difficulty },
      });
    } else if (newChallenge.type === 'THEORETICAL') {
      void this.router.navigate(['/challenges/theoretical/authoring', newChallenge.id]);
    }
  }

  /** Reloads the catalog after deleting or archiving a challenge. */
  onChallengeDeleted(): void {
    this.itemsResource.reload();
  }

  /**
   * Opens the version history modal for the selected challenge.
   */
  onHistoryRequested(selectedChallenge: Challenge): void {
    this.selectedHistoryChallenge.set(selectedChallenge);
    this.isHistoryModalOpen.set(true);
  }

  /**
   * Closes the version history modal and clears the selection.
   */
  onHistoryClosed(): void {
    this.isHistoryModalOpen.set(false);
    this.selectedHistoryChallenge.set(null);
  }
}
