import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
  GenericTitle,
  GenericTabs,
  GenericTabItem,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericPagination,
  GenericDisclosure,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { AuthService } from '../../../../core/auth/auth.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge } from '../../types/challenge-response';
import { ChallengeFilters, DEFAULT_CHALLENGE_FILTERS } from '../../types/challenge-filters';
import { TeacherCatalogTableComponent } from '../../ui/teacher-catalog-table/teacher-catalog-table.component';
import { ChallengeDeleteModalComponent } from '../../components/challenge-delete-modal/challenge-delete-modal.component';
import { ChallengeCreateModalComponent } from '../../components/challenge-create-modal/challenge-create-modal.component';

@Component({
  selector: 'app-challenge-list-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericEmptyState,
    GenericCallout,
    GenericButton,
    GenericButtonStyle,
    GenericSpinner,
    TeacherCatalogTableComponent,
    ChallengeDeleteModalComponent,
    GenericTitle,
    GenericTabs,
    GenericSearchField,
    GenericSelect,
    GenericPagination,
    GenericDisclosure,
    GenericSwitch,
    TPipe,
    ChallengeCreateModalComponent,
  ],
  templateUrl: './challenge-list-page.component.html',
  styleUrls: ['./challenge-list-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeListPageComponent {
  private readonly service = inject(ChallengesService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);

  /** Authoring actions need the challenge author: the engine rejects anyone else. */
  readonly currentUserId = computed(() => this.auth.currentUser()?.id ?? null);
  readonly isAdmin = this.tokenStore.isAdmin;

  readonly activeFilters = signal<ChallengeFilters>({ ...DEFAULT_CHALLENGE_FILTERS, size: 4 });
  readonly material = signal('ALL');
  readonly selectedDeleteChallenge = signal<Challenge | null>(null);
  readonly isDeleteModalOpen = signal(false);

  private readonly serverFilters = computed(
    () => {
      const { page, size, status, type, difficulty } = this.activeFilters();
      return { page, size, status, type, difficulty, includeArchived: true };
    },
    {
      equal: (a, b) =>
        a.page === b.page &&
        a.size === b.size &&
        a.status === b.status &&
        a.type === b.type &&
        a.difficulty === b.difficulty,
    },
  );
  readonly itemsResource = this.service.getChallengesResource(this.serverFilters);

  /** Steps back when a reload leaves the current page beyond the last available one. */
  private readonly clampOutOfRangePage = effect(() => {
    if (this.itemsResource.isLoading() || this.itemsResource.error()) return;
    const response = this.itemsResource.value();
    if (!response) return;
    const { page } = this.activeFilters();
    if (page > 0 && response.totalPages > 0 && page >= response.totalPages) {
      this.activeFilters.update(current => ({ ...current, page: response.totalPages - 1 }));
    }
  });

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      ['ALL', 'all'],
      ['PUBLISHED', 'published'],
      ['DRAFT', 'drafts'],
      ['ARCHIVED', 'archived'],
    ].map(([id, key]) => ({ id, label: this.i18n.t('teacherCatalog.' + key) }));
  });
  readonly typeOptions = computed(() =>
    this.options([
      ['ALL', 'allTypes'],
      ['THEORETICAL', 'types.THEORETICAL'],
      ['PRACTICAL', 'types.PRACTICAL'],
    ]),
  );
  readonly materialOptions = computed(() =>
    this.options([
      ['ALL', 'allMaterials'],
      ['WITH', 'withMaterial'],
      ['WITHOUT', 'withoutMaterial'],
    ]),
  );
  readonly difficultyOptions = computed(() =>
    this.options([
      ['ALL', 'allDifficulties'],
      ['BASIC', 'difficulties.BASIC'],
      ['MEDIUM', 'difficulties.MEDIUM'],
      ['ADVANCED', 'difficulties.ADVANCED'],
    ]),
  );

  private options(entries: string[][]): GenericSelectOption[] {
    this.i18n.lang();
    return entries.map(([value, key]) => ({ value, label: this.i18n.t('teacherCatalog.' + key) }));
  }

  setStatus(status: string): void {
    if (status === 'ALL' || status === 'PUBLISHED' || status === 'DRAFT' || status === 'ARCHIVED')
      this.updateFilters({ status });
  }
  setType(type: string): void {
    if (type === 'ALL' || type === 'THEORETICAL' || type === 'PRACTICAL')
      this.updateFilters({ type });
  }
  setDifficulty(difficulty: string): void {
    if (
      difficulty === 'ALL' ||
      difficulty === 'BASIC' ||
      difficulty === 'MEDIUM' ||
      difficulty === 'ADVANCED'
    )
      this.updateFilters({ difficulty });
  }
  updateFilters(filters: Partial<ChallengeFilters>): void {
    const changesServerFilter =
      filters.status !== undefined ||
      filters.type !== undefined ||
      filters.difficulty !== undefined;
    this.activeFilters.update(current => ({
      ...current,
      ...filters,
      page: changesServerFilter ? 0 : current.page,
    }));
  }
  setPage(page: number): void {
    if (Number.isInteger(page) && page >= 0 && page < this.paginationInfo().totalPages)
      this.activeFilters.update(current => ({ ...current, page }));
  }
  resetFilters(): void {
    this.activeFilters.set({ ...DEFAULT_CHALLENGE_FILTERS, size: 4 });
    this.material.set('ALL');
  }
  openDetail(challenge: Challenge): void {
    void this.router.navigate(['/challenges', challenge.id]);
  }
  openContent(challenge: Challenge): void {
    void this.router.navigate(['/challenges/practical/authoring', challenge.id]);
  }
  openDelete(challenge: Challenge): void {
    this.selectedDeleteChallenge.set(challenge);
    this.isDeleteModalOpen.set(true);
  }

  /** Controls challenge creation modal visibility */
  readonly isCreateModalOpen = signal(false);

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

  /** Whether the catalog result is narrowed by any teacher-selected criterion. */
  readonly hasActiveFilters = computed(() => {
    const filters = this.activeFilters();
    return (
      filters.search.trim().length > 0 ||
      filters.type !== 'ALL' ||
      filters.difficulty !== 'ALL' ||
      filters.status !== 'ALL' ||
      filters.mandatoryOnly ||
      this.material() !== 'ALL'
    );
  });

  /** Dynamically filtered challenges based on active criteria */
  readonly filteredChallenges = computed(() => {
    const filters = this.activeFilters();
    const query = filters.search.trim().toLowerCase();

    return this.currentChallenges().filter(challenge => {
      if (this.material() === 'WITH' && !challenge.contentReference) return false;
      if (this.material() === 'WITHOUT' && challenge.contentReference) return false;
      // 1. Text search
      if (
        query &&
        !challenge.title.toLowerCase().includes(query) &&
        !challenge.description?.toLowerCase().includes(query)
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
      void this.router.navigate(['/challenges/practical/authoring', newChallenge.id]);
    } else if (newChallenge.type === 'THEORETICAL') {
      void this.router.navigate(['/challenges/theoretical/authoring', newChallenge.id]);
    }
  }

  /** Reloads the catalog after deleting or archiving a challenge. */
  onChallengeDeleted(): void {
    this.isDeleteModalOpen.set(false);
    this.selectedDeleteChallenge.set(null);

    const filters = this.activeFilters();
    const archivedChallengeLeavesCurrentTab =
      filters.status === 'DRAFT' || filters.status === 'PUBLISHED';
    const shouldStepBack =
      archivedChallengeLeavesCurrentTab &&
      this.currentChallenges().length === 1 &&
      filters.page > 0;

    if (shouldStepBack) {
      this.activeFilters.update(current => ({ ...current, page: current.page - 1 }));
      return;
    }

    this.itemsResource.reload();
  }

  /**
   * Opens the contextual history using the existing Motor challenge identifier.
   */
  onHistoryRequested(selectedChallenge: Challenge): void {
    void this.router.navigate(['/challenges', selectedChallenge.id, 'versions']);
  }
}
