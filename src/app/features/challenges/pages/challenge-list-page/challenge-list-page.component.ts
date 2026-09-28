import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge, ChallengeResponse } from '../../types/challenge-response';
import { ChallengeFilters, DEFAULT_CHALLENGE_FILTERS } from '../../types/challenge-filters';
import { MOCK_CHALLENGE_RESPONSE } from '../../data-access/challenges.mock';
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

  /** Local mock challenges fallback when backend response is not yet populated */
  readonly mockData = signal<ChallengeResponse>(MOCK_CHALLENGE_RESPONSE);

  /** Active filters for searching and filtering challenges */
  readonly activeFilters = signal<ChallengeFilters>(DEFAULT_CHALLENGE_FILTERS);

  /** Active challenge list: extracts content from itemsResource if resolved, otherwise from mockData */
  readonly currentChallenges = computed<Challenge[]>(() => {
    if (!this.itemsResource.error() && this.itemsResource.hasValue()) {
      return this.itemsResource.value()?.content ?? this.mockData().content;
    }
    return this.mockData().content;
  });

  /** Pagination info extracted from backend response or mockData */
  readonly paginationInfo = computed(() => {
    const res =
      !this.itemsResource.error() && this.itemsResource.hasValue()
        ? (this.itemsResource.value() ?? this.mockData())
        : this.mockData();
    return {
      page: res.page,
      size: res.size,
      totalElements: res.totalElements,
      totalPages: res.totalPages,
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

  /**
   * Handles deletion/archival of a challenge: updates local fallback and reloads resource.
   */
  onChallengeDeleted(deletedChallenge: Challenge): void {
    this.mockData.update(prev => ({
      ...prev,
      content: prev.content.filter(c => c.id !== deletedChallenge.id),
      totalElements: Math.max(0, prev.totalElements - 1),
    }));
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
