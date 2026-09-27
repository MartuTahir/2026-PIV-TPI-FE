import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { JsonPipe } from '@angular/common';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge } from '../../types/challenge-response';
import { ChallengeFilters, DEFAULT_CHALLENGE_FILTERS } from '../../types/challenge-filters';
import { MOCK_CHALLENGES } from '../../data-access/challenges.mock';
import { ChallengeCardComponent } from '../../components/challenge-card/challenge-card.component';
import { ChallengeFilteringComponent } from '../../components/challenge-filtering/challenge-filtering.component';

@Component({
  selector: 'app-challenge-list-page',
  standalone: true,
  imports: [
    JsonPipe,
    GenericEmptyState,
    GenericCallout,
    GenericButton,
    GenericSpinner,
    ChallengeCardComponent,
    ChallengeFilteringComponent,
  ],
  templateUrl: './challenge-list-page.component.html',
  styleUrls: ['./challenge-list-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeListPageComponent {
  private readonly service = inject(ChallengesService);

  readonly itemsResource = this.service.items;

  /** Mock challenges representing user's own challenges */
  readonly myChallenges = signal<Challenge[]>(MOCK_CHALLENGES);

  /** Active filters for searching and filtering challenges */
  readonly activeFilters = signal<ChallengeFilters>(DEFAULT_CHALLENGE_FILTERS);

  /** Dynamically filtered challenges based on active criteria */
  readonly filteredChallenges = computed(() => {
    const filters = this.activeFilters();
    const query = filters.search.trim().toLowerCase();

    return this.myChallenges().filter(challenge => {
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
}
