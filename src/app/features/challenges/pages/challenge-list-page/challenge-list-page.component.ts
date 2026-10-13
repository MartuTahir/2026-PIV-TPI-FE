import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { Observable, finalize } from 'rxjs';

import {
  GenericCallout,
  GenericButton,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericCheckbox,
  GenericSegmented,
  GenericSegmentedOption,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { AuthService } from '../../../../core/auth/auth.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import { ChallengesService } from '../../data-access/challenges.service';
import { ChallengeMarketplaceService } from '../../data-access/challenge-marketplace.service';
import { Challenge, UpdateChallengeRequest } from '../../types/challenge-response';
import { challengeErrorMessage } from '../../data-access/challenge-error-message';
import { ChallengeFilters, DEFAULT_CHALLENGE_FILTERS } from '../../types/challenge-filters';
import { canManageChallenge } from '../../utils/challenge-authoring.util';
import { TeacherCatalogTableComponent } from '../../ui/teacher-catalog-table/teacher-catalog-table.component';
import { ChallengeSidePanelComponent } from '../../ui/challenge-side-panel/challenge-side-panel.component';
import { ChallengeDeleteModalComponent } from '../../components/challenge-delete-modal/challenge-delete-modal.component';

/** Rows per catalog page; the side panel height is sized for it. */
const CATALOG_PAGE_SIZE = 5;

@Component({
  selector: 'app-challenge-list-page',
  standalone: true,
  imports: [
    GenericEmptyState,
    GenericCallout,
    GenericButton,
    GenericSkeleton,
    TeacherCatalogTableComponent,
    ChallengeSidePanelComponent,
    ChallengeDeleteModalComponent,
    GenericTitle,
    GenericSegmented,
    GenericSearchField,
    GenericSelect,
    GenericPagination,
    GenericCheckbox,
    TPipe,
  ],
  templateUrl: './challenge-list-page.component.html',
  styleUrls: ['./challenge-list-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeListPageComponent {
  private readonly service = inject(ChallengesService);
  private readonly marketplace = inject(ChallengeMarketplaceService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly permissionsService = inject(PermissionsService);
  private readonly tableArea = viewChild<ElementRef<HTMLElement>>('tableArea');

  /** Authoring actions need the challenge author: the engine rejects anyone else. */
  readonly currentUserId = computed(() => this.auth.currentUser()?.id ?? null);
  readonly isAdmin = this.tokenStore.isAdmin;
  readonly canViewHistory = computed(
    () => this.permissionsService.can('authorChallenges') || this.isAdmin(),
  );

  readonly activeFilters = signal<ChallengeFilters>({
    ...DEFAULT_CHALLENGE_FILTERS,
    size: CATALOG_PAGE_SIZE,
  });
  readonly material = signal('ALL');

  readonly selectedChallengeId = signal<string | null>(null);
  readonly selectedChallenge = computed(() => {
    const id = this.selectedChallengeId();
    if (!id) return null;
    return this.filteredChallenges().find(c => c.id === id) ?? null;
  });
  readonly activeDrawerTab = signal<'details' | 'history'>('details');
  readonly panelEditing = signal(false);
  readonly panelSaving = signal(false);
  readonly panelSaveError = signal<string | null>(null);
  private readonly historyTargetId = signal<string | null>(null);

  readonly versionsResource = this.service.getChallengeVersionsResource(
    () => this.historyTargetId() ?? undefined,
  );
  readonly versionsList = computed(() =>
    this.versionsResource.error() ? undefined : this.versionsResource.value(),
  );

  readonly selectedDeleteChallenge = signal<Challenge | null>(null);
  readonly isDeleteModalOpen = signal(false);
  readonly publishingChallengeId = signal<string | null>(null);
  readonly publishFeedback = signal<{ tone: 'success' | 'danger'; message: string } | null>(null);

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
        a.difficulty === b.difficulty &&
        a.includeArchived === b.includeArchived,
    },
  );

  readonly itemsResource = this.service.getChallengesResource(this.serverFilters);

  constructor() {
    effect(() => {
      if (this.itemsResource.isLoading() || this.itemsResource.error()) {
        return;
      }
      const current = this.itemsResource.value();
      const page = this.activeFilters().page;
      if (current && current.totalPages > 0 && page >= current.totalPages) {
        this.setPage(current.totalPages - 1);
      }
    });

    // The side panel is as tall as the table itself. Sinks whenever tableArea renders.
    effect(onCleanup => {
      const area = this.tableArea()?.nativeElement;
      if (!area || typeof ResizeObserver === 'undefined') {
        return;
      }
      let watchedWrap: HTMLElement | null = null;
      const sync = (): void => {
        const wrap = area.querySelector<HTMLElement>('.tpi-table-wrap');
        if (wrap && wrap !== watchedWrap) {
          observer.observe(wrap);
          watchedWrap = wrap;
        }
        area.parentElement?.style.setProperty(
          '--table-height',
          wrap ? `${wrap.getBoundingClientRect().height}px` : 'auto',
        );
      };
      const observer = new ResizeObserver(sync);
      observer.observe(area);
      sync();
      onCleanup(() => observer.disconnect());
    });
  }

  readonly statusOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'ALL', label: this.i18n.t('teacherCatalog.all') },
      { value: 'DRAFT', label: this.i18n.t('teacherCatalog.drafts') },
      { value: 'PUBLISHED', label: this.i18n.t('teacherCatalog.published') },
      { value: 'ARCHIVED', label: this.i18n.t('teacherCatalog.archived') },
    ];
  });

  readonly typeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'ALL', label: this.i18n.t('teacherCatalog.allTypes') },
      { value: 'PRACTICAL', label: this.i18n.t('teacherCatalog.types.PRACTICAL') },
      { value: 'THEORETICAL', label: this.i18n.t('teacherCatalog.types.THEORETICAL') },
    ];
  });

  readonly difficultyOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'ALL', label: this.i18n.t('teacherCatalog.allDifficulties') },
      { value: 'BASIC', label: this.i18n.t('teacherCatalog.difficulties.BASIC') },
      { value: 'MEDIUM', label: this.i18n.t('teacherCatalog.difficulties.MEDIUM') },
      { value: 'ADVANCED', label: this.i18n.t('teacherCatalog.difficulties.ADVANCED') },
    ];
  });

  readonly materialOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'ALL', label: this.i18n.t('teacherCatalog.allMaterials') },
      { value: 'WITH', label: this.i18n.t('teacherCatalog.withMaterial') },
      { value: 'WITHOUT', label: this.i18n.t('teacherCatalog.withoutMaterial') },
    ];
  });

  setStatus(status: string): void {
    if (!['ALL', 'DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(status)) return;
    this.clearSelection();
    this.activeFilters.update(current => ({
      ...current,
      status: status as ChallengeFilters['status'],
      page: 0,
    }));
  }

  setType(type: string): void {
    if (!['ALL', 'PRACTICAL', 'THEORETICAL'].includes(type)) return;
    this.clearSelection();
    this.activeFilters.update(current => ({
      ...current,
      type: type as ChallengeFilters['type'],
      page: 0,
    }));
  }

  setDifficulty(difficulty: string): void {
    if (!['ALL', 'BASIC', 'MEDIUM', 'ADVANCED'].includes(difficulty)) return;
    this.clearSelection();
    this.activeFilters.update(current => ({
      ...current,
      difficulty: difficulty as ChallengeFilters['difficulty'],
      page: 0,
    }));
  }

  setMaterial(material: string): void {
    if (this.material() === material) return;
    this.clearSelection();
    this.material.set(material);
  }

  setPage(page: number): void {
    if (Number.isInteger(page) && page >= 0 && page < this.paginationInfo().totalPages) {
      this.clearSelection();
      this.activeFilters.update(current => ({ ...current, page }));
    }
  }

  updateFilters(partial: Partial<ChallengeFilters>): void {
    this.clearSelection();
    this.activeFilters.update(current => ({ ...current, ...partial }));
  }

  /** Every criterion resetFilters clears, so the reset button count matches what it undoes. */
  readonly activeFilterCount = computed(() => {
    const filters = this.activeFilters();
    return [
      filters.search.trim().length > 0,
      filters.status !== 'ALL',
      filters.type !== 'ALL',
      filters.difficulty !== 'ALL',
      filters.mandatoryOnly,
      this.material() !== 'ALL',
    ].filter(Boolean).length;
  });

  resetFilters(): void {
    this.clearSelection();
    this.activeFilters.set({ ...DEFAULT_CHALLENGE_FILTERS, size: CATALOG_PAGE_SIZE });
    this.material.set('ALL');
  }

  /** Toggles the panel's quick edit, dropping the error of a previous failed save. */
  setPanelEditing(editing: boolean): void {
    this.panelEditing.set(editing);
    this.panelSaveError.set(null);
  }

  private clearSelection(): void {
    this.panelEditing.set(false);
    if (this.selectedChallengeId()) {
      this.selectedChallengeId.set(null);
      this.historyTargetId.set(null);
    }
  }

  setDrawerTab(tab: 'details' | 'history'): void {
    this.activeDrawerTab.set(tab);
    if (tab === 'history' && this.selectedChallengeId()) {
      this.historyTargetId.set(this.selectedChallengeId());
    }
  }

  /** Saves the side panel's quick edit and refreshes the list with the new version. */
  saveFromPanel(payload: UpdateChallengeRequest): void {
    const id = this.selectedChallengeId();
    if (!id || this.panelSaving()) return;
    this.panelSaving.set(true);
    this.panelSaveError.set(null);
    this.service.updateChallenge(id, payload).subscribe({
      // Another challenge may be open by the time the PUT returns: leave its panel alone.
      next: () => {
        this.panelSaving.set(false);
        if (this.selectedChallengeId() === id) this.panelEditing.set(false);
        this.itemsResource.reload();
      },
      error: (err: unknown) => {
        this.panelSaving.set(false);
        if (this.selectedChallengeId() !== id) return;
        this.panelSaveError.set(
          challengeErrorMessage(err, this.i18n.t('challengeForm.errors.update')),
        );
      },
    });
  }

  openDrawerDetails(challenge: Challenge): void {
    this.setPanelEditing(false);
    this.selectedChallengeId.set(challenge.id);
    this.activeDrawerTab.set('details');
    this.historyTargetId.set(null);
  }

  openDrawerHistory(challenge: Challenge): void {
    if (!this.canViewHistory()) {
      return;
    }
    this.setPanelEditing(false);
    this.selectedChallengeId.set(challenge.id);
    this.activeDrawerTab.set('history');
    this.historyTargetId.set(challenge.id);
  }

  closeDrawer(): void {
    this.setPanelEditing(false);
    this.selectedChallengeId.set(null);
    this.historyTargetId.set(null);
  }

  /** Opens the side panel straight in quick-edit mode. */
  openPanelEdit(challenge: Challenge): void {
    this.openDrawerDetails(challenge);
    this.setPanelEditing(true);
  }

  /** Publishes a draft from the catalog using the same Motor transition as the detail page. */
  publishChallenge(challenge: Challenge): void {
    if (
      this.publishingChallengeId() ||
      challenge.status !== 'DRAFT' ||
      !canManageChallenge(challenge, this.currentUserId(), this.isAdmin())
    ) {
      return;
    }

    this.publishingChallengeId.set(challenge.id);
    this.publishFeedback.set(null);
    this.service.updateChallengeStatus(challenge.id, 'PUBLISHED').subscribe({
      next: published => {
        this.itemsResource.value.update(page =>
          page
            ? {
                ...page,
                content: page.content.map(item =>
                  item.id === challenge.id ? { ...item, status: published.status } : item,
                ),
              }
            : page,
        );
        this.publishFeedback.set({
          tone: 'success',
          message: this.i18n.t('teacherCatalog.publication.success', { title: challenge.title }),
        });
        this.publishingChallengeId.set(null);
        this.itemsResource.reload();
      },
      error: (failure: unknown) => {
        this.publishFeedback.set({
          tone: 'danger',
          message: challengeErrorMessage(failure, this.i18n.t('challengeForm.errors.publish')),
        });
        this.publishingChallengeId.set(null);
      },
    });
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
  readonly hasActiveFilters = computed(() => this.activeFilterCount() > 0);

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

  /** Challenge whose marketplace request is in flight. */
  readonly sharingBusyId = signal<string | null>(null);
  /** Outcome of the last marketplace request, announced above the catalog. */
  readonly sharingFeedback = signal<SharingFeedback | null>(null);

  /** Shares a theoretical challenge in the professors' marketplace (G09-HU46). */
  onShare(item: Challenge): void {
    this.runSharing(item, () => this.marketplace.publish(item.id), 'teacherCatalog.sharing.shared');
  }

  /** Withdraws a challenge from the professors' marketplace. */
  onUnshare(item: Challenge): void {
    this.runSharing(
      item,
      () => this.marketplace.withdraw(item.id),
      'teacherCatalog.sharing.withdrawn',
    );
  }

  private runSharing(
    item: Challenge,
    request: () => Observable<unknown>,
    successKey: string,
  ): void {
    if (this.sharingBusyId()) return;
    this.sharingBusyId.set(item.id);
    this.sharingFeedback.set(null);
    request()
      .pipe(finalize(() => this.sharingBusyId.set(null)))
      .subscribe({
        next: () => {
          this.sharingFeedback.set({ tone: 'success', key: successKey, title: item.title });
          this.itemsResource.reload();
        },
        error: (failure: unknown) =>
          this.sharingFeedback.set({
            tone: 'danger',
            key: sharingErrorKey(failure),
            title: item.title,
          }),
      });
  }

  openCreatePage(): void {
    void this.router.navigate(['/challenges/new']);
  }

  /** Opens the professors' shared challenge marketplace (G09-HU46). */
  openMarketplacePage(): void {
    void this.router.navigate(['/challenges/marketplace']);
  }

  /** Reloads the catalog after deleting or archiving a challenge. */
  onChallengeDeleted(): void {
    if (this.selectedChallenge()?.id === this.selectedDeleteChallenge()?.id) {
      this.closeDrawer();
    }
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
}

/** Outcome of a marketplace publish or withdraw request. */
export interface SharingFeedback {
  tone: 'success' | 'danger';
  key: string;
  title: string;
}

/** A 409 means the engine rejected the publication (incomplete or unconfirmed content). */
function sharingErrorKey(failure: unknown): string {
  if (failure instanceof HttpErrorResponse && failure.status === 409) {
    return 'teacherCatalog.sharing.rejected';
  }
  if (failure instanceof HttpErrorResponse && failure.status === 403) {
    return 'teacherCatalog.sharing.forbidden';
  }
  return 'teacherCatalog.sharing.error';
}
