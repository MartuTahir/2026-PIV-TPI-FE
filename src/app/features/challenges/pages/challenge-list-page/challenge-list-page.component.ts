import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, finalize } from 'rxjs';

import {
  GenericCallout,
  GenericButton,
  GenericButtonStyle,
  GenericConfirmModal,
  GenericDrawer,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericSwitch,
  GenericSegmented,
  GenericSegmentedOption,
  GenericIcon,
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import {
  PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  persistPageSize,
  readPersistedPageSize,
} from '../../../../core/pagination';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { AuthService } from '../../../../core/auth/auth.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ToastService } from '../../../../core/services/toast.service';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';

import { ChallengesService } from '../../data-access/challenges.service';
import { AuthoringParametersService } from '../../data-access/authoring-parameters.service';
import { ChallengeMarketplaceService } from '../../data-access/challenge-marketplace.service';
import { ChallengePoolCountService } from '../../practical-challenges/data-access/challenge-pool-count.service';
import {
  Challenge,
  ChallengeResponse,
  UpdateChallengeRequest,
} from '../../types/challenge-response';
import { isSharingRefusal } from '../../types/challenge-marketplace';
import {
  inlineErrors,
  challengeErrorReason,
  challengeErrorStatus,
} from '../../data-access/challenge-error-message';
import {
  challengeLoadErrorKey,
  challengeMutationErrorKey,
  challengePublicationErrorKey,
} from '../../data-access/challenge-page-errors';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { ChallengeFilters, DEFAULT_CHALLENGE_FILTERS } from '../../types/challenge-filters';
import { canManageChallenge } from '../../utils/challenge-authoring.util';
import {
  QuizEditAvailability,
  offersQuizEdit,
  quizEditAvailability,
} from '../../utils/quiz-edit-availability.util';
import { TeachingDestination } from '../../data-access/teaching-options.models';
import { TeachingOptionsService } from '../../data-access/teaching-options.service';
import {
  CATALOG_PANEL_ID,
  TeacherCatalogTableComponent,
} from '../../ui/teacher-catalog-table/teacher-catalog-table.component';
import { ChallengeSidePanelComponent } from '../../ui/challenge-side-panel/challenge-side-panel.component';
import { ChallengeDeleteModalComponent } from '../../components/challenge-delete-modal/challenge-delete-modal.component';
import { CHALLENGES_HELP_TOPICS } from '../../help-topics';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../core/utils/persisted-view-mode.util';
import { debouncedText } from '../../utils/debounced-text.util';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { foldText } from '../../../../core/utils/fold-text';

/** Rows per catalog page by presentation: the platform standard is 10 in list, 12 in cards. */
const CATALOG_PAGE_SIZES: Record<ViewMode, number> = {
  list: PAGE_SIZE.list,
  cards: PAGE_SIZE.cards,
};
/** Largest page supported by the challenge service, used to search all loaded titles. */
const CATALOG_SEARCH_SIZE = 100;

/** Page size of the back-link lookup, and the pages it is willing to scan. */
const CATALOG_RESTORE_PAGE_SIZE = 100;
const CATALOG_RESTORE_MAX_PAGES = 10;

/** `localStorage` key of the cards/list preference of this screen (list-views skill). */
export const CATALOG_VIEW_KEY = 'tpi.view.challenges.catalog';

@Component({
  selector: 'app-challenge-list-page',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    ErrorStateComponent,
    GenericEmptyState,
    GenericCallout,
    GenericButton,
    GenericConfirmModal,
    GenericDrawer,
    OverlayFocusDirective,
    GenericButtonStyle,
    GenericSkeleton,
    TeacherCatalogTableComponent,
    ChallengeSidePanelComponent,
    ChallengeDeleteModalComponent,
    GenericTitle,
    GenericSegmented,
    GenericIcon,
    GenericSearchField,
    GenericSelect,
    GenericPagination,
    GenericSwitch,
    GenericViewToggle,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './challenge-list-page.component.html',
  styleUrls: ['./challenge-list-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
/**
 * Teacher challenge catalog.
 *
 * Status, type and difficulty are sent to Motor. Title search is applied locally
 * because the current endpoint does not support a search parameter.
 * The default layout is `list` (dense management data); the cards/list choice
 * is remembered per screen.
 */
export class ChallengeListPageComponent {
  protected readonly help = CHALLENGES_HELP_TOPICS;

  private readonly service = inject(ChallengesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly marketplace = inject(ChallengeMarketplaceService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly teaching = inject(TeachingOptionsService);
  private readonly i18n = inject(I18nPort);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly permissionsService = inject(PermissionsService);
  private readonly authoringParameters = inject(AuthoringParametersService);

  /** Success is announced here; the callouts above the catalog are for persistent errors. */
  private readonly toast = inject(ToastService);
  private readonly poolCounts = inject(ChallengePoolCountService);
  /** Pool rows per challenge across the teacher's cohorts, for the variant badge of the catalog. */
  readonly variantCounts = this.poolCounts.variantCounts;
  /** Cohorts whose pools are counted: the teacher's own, once their list has settled. */
  private readonly poolCohortIds = computed<readonly string[]>(() =>
    this.poolCounts.enabled() && !this.trackingLoading()
      ? this.trackingOptions().cohorts.map(cohort => cohort.value)
      : [],
  );
  /** Backoffice experience by difficulty, for the settings shown in the side panel. */
  protected readonly xpByDifficulty = computed(
    () => this.authoringParameters.parameters()?.xpByDifficulty ?? null,
  );
  private readonly tableArea = viewChild<ElementRef<HTMLElement>>('tableArea');

  /** Authoring actions need the challenge author: the engine rejects anyone else. */
  readonly currentUserId = computed(() => this.auth.currentUser()?.id ?? null);
  readonly isAdmin = this.tokenStore.isAdmin;
  readonly canViewHistory = computed(
    () => this.permissionsService.can('authorChallenges') || this.isAdmin(),
  );
  /**
   * Attempt tracking is scoped by cohort: opening it needs the author capability
   * of the route plus the authenticated professor's own cohorts.
   */
  readonly canViewTracking = computed(
    () =>
      this.permissionsService.can('authorChallenges') &&
      this.permissionsService.can('listOwnCohorts'),
  );

  /** Cards or list presentation of the same challenges; switching keeps the visible rows in place. */
  readonly viewMode = signal<ViewMode>(readPersistedViewMode(CATALOG_VIEW_KEY, 'list'));

  readonly activeFilters = signal<ChallengeFilters>({
    ...DEFAULT_CHALLENGE_FILTERS,
    size: readPersistedPageSize(CATALOG_PAGE_SIZES[this.viewMode()]),
  });
  readonly material = signal('ALL');
  /** Title query applied locally after typing pauses. */
  private readonly appliedSearch = debouncedText(() => this.activeFilters().search);
  /** Material choice as Motor's `hasContent` criterion; absent when both are listed. */
  private readonly hasContentCriterion = computed<boolean | undefined>(() => {
    const material = this.material();
    return material === 'WITH' ? true : material === 'WITHOUT' ? false : undefined;
  });
  readonly filtersOpen = signal(false);
  readonly filtersPanelId = 'challenge-catalog-filters';
  /** Id of the details region disclosed by the row triggers (`aria-controls` target). */
  readonly panelId = CATALOG_PANEL_ID;

  readonly selectedChallengeId = signal<string | null>(null);
  readonly selectedChallenge = computed(() => {
    const id = this.selectedChallengeId();
    if (!id) return null;
    return this.currentChallenges().find(c => c.id === id) ?? null;
  });
  readonly activeDrawerTab = signal<'details' | 'history'>('details');
  readonly panelEditing = signal(false);
  readonly panelSaving = signal(false);
  readonly panelSaveError = signal<string | null>(null);
  private readonly historyTargetId = signal<string | null>(null);

  /** The tracking entry stays collapsed until the teacher asks for it. */
  readonly trackingOpen = signal(false);
  /** Cohort chosen for tracking; only its id travels to the tracking URL. */
  readonly trackingSelection = signal<TeachingDestination | undefined>(undefined);
  readonly trackingOptions = computed(() => this.teaching.options());
  readonly trackingLoading = computed(() => this.teaching.loading());
  readonly trackingFailed = computed(() => this.teaching.error() !== undefined);
  /** Query params of the tracking back link, which point at one challenge and cohort. */
  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  /** Challenge already restored from the URL, so a later reload cannot reopen it. */
  private restoredFromQuery: string | null = null;
  /** Challenge of the tracking back link, waiting for its row to reach the loaded page. */
  private readonly pendingRestoreId = signal<string | null>(null);

  readonly versionsResource = this.service.getChallengeVersionsResource(
    () => this.historyTargetId() ?? undefined,
    inlineErrors(),
  );
  readonly versionsList = computed(() =>
    this.versionsResource.error() ? undefined : this.versionsResource.value(),
  );

  /**
   * State of the "Editar preguntas" action in the side panel; null hides it for the selection. Attempts
   * do not close it: the composer tells how many there are, and they keep their version.
   */
  readonly selectedQuizEdit = computed<QuizEditAvailability | null>(() => {
    const challenge = this.selectedChallenge();
    if (!challenge || !this.offersQuizEditTo(challenge)) return null;
    return quizEditAvailability(challenge);
  });

  readonly selectedDeleteChallenge = signal<Challenge | null>(null);
  readonly isDeleteModalOpen = signal(false);
  /** Challenge whose archive request is in flight; another archive waits for it. */
  readonly archivingChallengeId = signal<string | null>(null);
  /** A failed row lookup must not silently leave the teacher on the wrong page. */
  readonly restoreWarning = signal(false);
  readonly catalogErrorKey = computed(() =>
    challengeLoadErrorKey(this.itemsResource.error(), 'teacherCatalog'),
  );

  /** Outcome of the last archive request, announced above the catalog. */
  readonly archiveFeedback = signal<{ tone: 'success' | 'danger'; message: string } | null>(null);
  readonly publishingChallengeId = signal<string | null>(null);
  readonly publishFeedback = signal<{ tone: 'success' | 'danger'; message: string } | null>(null);
  /** The challenge being published waits for its bug-fixing or refactoring baseline (#2951). */
  readonly validatingBaseline = computed(() => {
    const id = this.publishingChallengeId();
    return !!id && this.service.baselinesWaiting().has(id);
  });
  /** Draft waiting for the teacher to confirm its publication. */
  readonly publishCandidate = signal<Challenge | null>(null);
  readonly isPublishConfirmOpen = computed(() => this.publishCandidate() !== null);
  /** Shared challenge waiting for the teacher to confirm its withdrawal. */
  readonly unshareCandidate = signal<Challenge | null>(null);
  readonly isUnshareConfirmOpen = computed(() => this.unshareCandidate() !== null);

  /** Filter criteria that determine result composition. Page is intentionally excluded so page changes don't discard snapshot. */
  readonly filterCriteria = computed(
    () => {
      const { status, type, difficulty, mandatoryOnly } = this.activeFilters();
      return {
        search: this.appliedSearch(),
        status,
        type,
        difficulty,
        mandatoryOnly,
        material: this.material(),
      };
    },
    {
      equal: (a, b) =>
        a.search === b.search &&
        a.status === b.status &&
        a.type === b.type &&
        a.difficulty === b.difficulty &&
        a.mandatoryOnly === b.mandatoryOnly &&
        a.material === b.material,
    },
  );

  /** Page number, automatically reset to 0 whenever any search or filter criterion changes. */
  readonly page = linkedSignal({
    source: this.filterCriteria,
    computation: () => 0,
  });

  /** Last successful catalog page snapshot, kept mounted during page navigation. Resets on filter changes. */
  readonly snapshot = linkedSignal({
    source: this.filterCriteria,
    computation: (): ChallengeResponse | undefined => undefined,
  });

  private readonly serverFilters = computed(
    () => {
      const { size, status, type, difficulty, mandatoryOnly } = this.activeFilters();
      const isSearching = this.appliedSearch().length > 0;
      return {
        page: isSearching ? 0 : this.page(),
        size: isSearching ? CATALOG_SEARCH_SIZE : size,
        status,
        type,
        difficulty,
        includeArchived: true,
        mandatoryOnly,
        hasContent: this.hasContentCriterion(),
      };
    },
    {
      equal: (a, b) =>
        a.page === b.page &&
        a.size === b.size &&
        a.status === b.status &&
        a.type === b.type &&
        a.difficulty === b.difficulty &&
        a.includeArchived === b.includeArchived &&
        a.mandatoryOnly === b.mandatoryOnly &&
        a.hasContent === b.hasContent,
    },
  );

  readonly itemsResource = this.service.getCatalogResource(
    this.serverFilters,
    () => this.appliedSearch().length > 0,
    inlineErrors(),
  );
  readonly isSearchLoading = computed(
    () => this.appliedSearch().length > 0 && this.itemsResource.isLoading(),
  );

  constructor() {
    // The catalog has no cohort of its own: the pools of every cohort the teacher teaches are
    // counted, so the badge shows as soon as the catalog does.
    effect(() => {
      this.poolCounts.select(this.poolCohortIds());
    });

    // The badge needs the teacher's cohorts, so they load with the catalog, not only on the
    // first tracking open.
    effect(() => {
      if (this.poolCounts.enabled()) {
        this.teaching.load();
      }
    });

    effect(() => {
      const p = this.page();
      untracked(() => {
        if (this.activeFilters().page !== p) {
          this.activeFilters.update(c => ({ ...c, page: p }));
        }
      });
    });

    effect(() => {
      const current = this.itemsResource.value();
      if (current && !this.itemsResource.error()) {
        this.snapshot.set(current);
      }
    });

    effect(() => {
      if (this.itemsResource.isLoading() || this.itemsResource.error()) {
        return;
      }
      const current = this.itemsResource.value();
      const page = this.page();
      const totalPages = this.paginationInfo().totalPages;
      if (current && totalPages > 0 && page >= totalPages) {
        this.setPage(totalPages - 1);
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

    // The professor's cohorts load on demand: the first tracking open, or the back
    // link that carries a cohort. Nothing is fetched for a professor who never
    // opens the tracking entry.
    effect(() => {
      const wanted = this.trackingOpen() || Boolean(this.queryParams().get('cohortId'));
      if (wanted && this.canViewTracking()) {
        this.teaching.load();
      }
    });

    // Prefill the cohort choice once the authoritative options arrive; the tracking
    // URL context wins and a single own cohort saves a click. Opening tracking still
    // needs the teacher's confirmation, and a selection the fresh options no longer
    // offer is dropped instead of travelling to the tracking URL.
    effect(() => {
      const options = this.trackingOptions();
      if (!this.canViewTracking() || this.trackingLoading() || this.trackingFailed()) {
        return;
      }
      const current = this.trackingSelection();
      if (current && options.cohorts.some(cohort => cohort.value === current.cohortId)) {
        return;
      }
      const fromUrl = options.cohorts.find(
        cohort => cohort.value === this.queryParams().get('cohortId'),
      );
      const preferred = fromUrl ?? (options.cohorts.length === 1 ? options.cohorts[0] : undefined);
      this.trackingSelection.set(
        preferred ? { courseId: preferred.courseId, cohortId: preferred.value } : undefined,
      );
    });

    // The tracking back link asks for one challenge: open it once its row belongs to
    // the loaded page, moving to the page that holds it when it is not the current one.
    effect(() => {
      const requested = this.queryParams().get('challenge');
      if (!requested || requested === this.restoredFromQuery) {
        return;
      }
      if (this.itemsResource.isLoading() || this.itemsResource.error()) {
        return;
      }
      this.restoredFromQuery = requested;
      this.pendingRestoreId.set(requested);
      this.seekPendingChallenge(requested);
    });

    // The requested row reached the loaded page: open it and stop waiting for it.
    effect(() => {
      const pending = this.pendingRestoreId();
      if (!pending) {
        return;
      }
      if (this.itemsResource.isLoading() || this.itemsResource.error()) {
        return;
      }
      const challenge = this.currentChallenges().find(item => item.id === pending);
      if (!challenge) {
        return;
      }
      this.pendingRestoreId.set(null);
      if (this.selectedChallengeId() !== pending) {
        this.openDrawerDetails(challenge);
      }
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
    }));
  }

  setType(type: string): void {
    if (!['ALL', 'PRACTICAL', 'THEORETICAL'].includes(type)) return;
    this.clearSelection();
    this.activeFilters.update(current => ({
      ...current,
      type: type as ChallengeFilters['type'],
    }));
  }

  setDifficulty(difficulty: string): void {
    if (!['ALL', 'BASIC', 'MEDIUM', 'ADVANCED'].includes(difficulty)) return;
    this.clearSelection();
    this.activeFilters.update(current => ({
      ...current,
      difficulty: difficulty as ChallengeFilters['difficulty'],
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
      this.page.set(page);
      this.activeFilters.update(current => ({ ...current, page }));
      this.focusCatalogTop();
    }
  }

  updateFilters(partial: Partial<ChallengeFilters>): void {
    this.clearSelection();
    if (partial.page !== undefined) {
      this.page.set(partial.page);
    }
    this.activeFilters.update(current => ({
      ...current,
      ...partial,
      page: partial.page ?? this.page(),
    }));
  }

  /** Size choices the pager offers for the active presentation. */
  readonly pageSizeOptions = computed(() => PAGE_SIZE_OPTIONS[this.viewMode()]);

  /** A new page size always restarts from the first page. */
  setPageSize(size: number): void {
    persistPageSize(size);
    this.updateFilters({ size, page: 0 });
  }

  /** Switching the layout keeps the filters and the first visible row: the page size changes. */
  setViewMode(mode: ViewMode): void {
    const previous = this.viewMode();
    this.viewMode.set(mode);
    persistViewMode(CATALOG_VIEW_KEY, mode);
    if (mode === previous) return;
    const size = readPersistedPageSize(CATALOG_PAGE_SIZES[mode]);
    const current = this.activeFilters();
    if (current.size === size) return;
    this.updateFilters({ size, page: Math.floor((current.page * current.size) / size) });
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
    this.activeFilters.set({
      ...DEFAULT_CHALLENGE_FILTERS,
      size: readPersistedPageSize(CATALOG_PAGE_SIZES[this.viewMode()]),
    });
    this.material.set('ALL');
  }

  /** Toggles the panel's quick edit, dropping the error of a previous failed save. */
  setPanelEditing(editing: boolean): void {
    this.panelEditing.set(editing);
    this.panelSaveError.set(null);
  }

  private clearSelection(): void {
    this.panelEditing.set(false);
    this.pendingRestoreId.set(null);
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
    this.service.updateChallenge(id, payload, { context: inlineErrors() }).subscribe({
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
          this.i18n.t(challengeMutationErrorKey(err, 'teacherCatalog.saveError')),
        );
      },
    });
  }

  openDrawerDetails(challenge: Challenge): void {
    this.setPanelEditing(false);
    this.selectedChallengeId.set(challenge.id);
    this.activeDrawerTab.set('details');
    // The catalog row can omit the full settings snapshot. Load the current version for preview.
    this.historyTargetId.set(challenge.id);
    this.trackingOpen.set(false);
  }

  openDrawerHistory(challenge: Challenge): void {
    if (!this.canViewHistory()) {
      return;
    }
    this.setPanelEditing(false);
    this.selectedChallengeId.set(challenge.id);
    this.activeDrawerTab.set('history');
    this.historyTargetId.set(challenge.id);
    this.trackingOpen.set(false);
  }

  /** Opens the details of the challenge whose tracking entry was requested. */
  openDrawerTracking(challenge: Challenge): void {
    if (!this.canViewTracking() || challenge.status === 'DRAFT') {
      return;
    }
    this.setPanelEditing(false);
    this.selectedChallengeId.set(challenge.id);
    this.activeDrawerTab.set('details');
    this.historyTargetId.set(null);
    this.trackingOpen.set(true);
  }

  /** Opens the tracking page of the selected challenge with the chosen cohort. */
  openTracking(): void {
    const challenge = this.selectedChallenge();
    const cohortId = this.trackingSelection()?.cohortId;
    if (!challenge || challenge.status === 'DRAFT' || !cohortId) {
      return;
    }
    // The selection must still belong to the authoritative options: a cohort removed
    // after a retry never travels to the tracking URL.
    if (!this.trackingOptions().cohorts.some(cohort => cohort.value === cohortId)) {
      return;
    }
    void this.router.navigate(['/challenges', challenge.id, 'tracking'], {
      queryParams: { cohortId },
    });
  }

  /**
   * Looks for the challenge of the tracking back link in the pages the server
   * offers under the active filters. The row always has to be visible to open its
   * panel, so the catalog moves to the page that holds it instead of showing a
   * detached challenge; the lookup is bounded and best effort.
   */
  private seekPendingChallenge(challengeId: string): void {
    this.restoreWarning.set(false);
    if (this.currentChallenges().some(item => item.id === challengeId)) {
      // Already loaded: the reveal effect opens it.
      return;
    }
    const filters = this.activeFilters();
    // The same criteria as the visible list, so the row's position matches its page.
    const hasContent = this.hasContentCriterion();
    const scan = (page: number): void => {
      this.service
        .getOwnChallenges(
          {
            page,
            size: CATALOG_RESTORE_PAGE_SIZE,
            status: filters.status,
            type: filters.type,
            difficulty: filters.difficulty,
            includeArchived: true,
            mandatoryOnly: filters.mandatoryOnly,
            hasContent,
          },
          { context: inlineErrors() },
        )
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: response => {
            // A newer restore, or a closed panel, cancelled this lookup.
            if (this.pendingRestoreId() !== challengeId) {
              return;
            }
            const index = response.content.findIndex(item => item.id === challengeId);
            if (index >= 0) {
              const targetPage = Math.floor(
                (page * CATALOG_RESTORE_PAGE_SIZE + index) / filters.size,
              );
              if (targetPage !== this.page()) {
                this.page.set(targetPage);
                this.activeFilters.update(current => ({ ...current, page: targetPage }));
              } else if (!this.currentChallenges().some(item => item.id === challengeId)) {
                // The row belongs to this page but is not in the loaded list (it changed since): stop looking.
                this.pendingRestoreId.set(null);
              }
              return;
            }
            if (page + 1 < response.totalPages && page + 1 < CATALOG_RESTORE_MAX_PAGES) {
              scan(page + 1);
              return;
            }
            this.pendingRestoreId.set(null);
          },
          // Keep the catalog usable and announce that the requested row could not be located.
          error: () => {
            if (this.pendingRestoreId() === challengeId) {
              this.pendingRestoreId.set(null);
              this.restoreWarning.set(true);
            }
          },
        });
    };
    scan(0);
  }

  /** Retries the professor's own cohorts after a failed load. */
  retryTracking(): void {
    this.teaching.reload();
  }

  /** Closes the panel, optionally returning focus to the row trigger that opened it. */
  closeDrawer(returnFocus = false): void {
    const triggerId = this.selectedChallengeId();
    this.setPanelEditing(false);
    this.selectedChallengeId.set(null);
    this.historyTargetId.set(null);
    this.trackingOpen.set(false);
    if (returnFocus && triggerId) {
      afterPaint(() => {
        document
          .querySelector<HTMLElement>(`[data-challenge-trigger="${escapeAttribute(triggerId)}"]`)
          ?.focus({ preventScroll: true });
      });
    }
  }

  /** Moves focus to the top of the catalog list (page changes, publish removal). */
  private focusCatalogTop(): void {
    afterPaint(() => {
      this.tableArea()?.nativeElement.focus({ preventScroll: true });
    });
  }

  /** Opens the shared authoring form with the selected challenge loaded for editing. */
  openPanelEdit(challenge: Challenge): void {
    void this.router.navigate(['/challenges', challenge.id, 'edit'], { state: { challenge } });
  }

  /**
   * Opens the quiz composer on the questions the challenge already has. Saving creates a new version: the
   * attempts already open or submitted keep theirs, and the composer says how many there are.
   */
  openQuestionsEditor(challenge: Challenge): void {
    void this.router.navigate(['/challenges/theoretical/authoring', challenge.id], {
      // The list is filtered by the course the quiz is written for; without it the composer
      // would decide by the global role alone. The composer names the challenge with the title
      // the professor already wrote.
      queryParams: {
        edit: 1,
        returnUrl: '/courses',
        courseCohortId: this.queryParams().get('cohortId'),
      },
      state: { challenge },
    });
  }

  private offersQuizEditTo(challenge: Challenge): boolean {
    return offersQuizEdit(
      challenge,
      canManageChallenge(challenge, this.currentUserId(), this.isAdmin()),
    );
  }

  /**
   * Asks for confirmation before publishing a draft: publication makes it visible
   * to students and no transition brings it back to draft. The confirmation never
   * opens while another publication is running.
   */
  requestPublish(challenge: Challenge): void {
    if (!this.canPublishFromCatalog(challenge)) {
      return;
    }
    this.publishCandidate.set(challenge);
  }

  /** Runs the publication the teacher just confirmed. */
  confirmPublish(): void {
    const challenge = this.publishCandidate();
    this.dismissPublish();
    if (challenge) {
      this.publishChallenge(challenge);
    }
  }

  /** Drops the pending publication without touching the draft. */
  dismissPublish(): void {
    this.publishCandidate.set(null);
  }

  private canPublishFromCatalog(challenge: Challenge): boolean {
    return (
      !this.publishingChallengeId() &&
      challenge.status === 'DRAFT' &&
      canManageChallenge(challenge, this.currentUserId(), this.isAdmin())
    );
  }

  /**
   * Publishes a draft from the catalog using the same Motor transition as the detail page.
   * The template reaches it only through `requestPublish` and its confirmation.
   */
  publishChallenge(challenge: Challenge): void {
    if (!this.canPublishFromCatalog(challenge)) {
      return;
    }

    this.publishingChallengeId.set(challenge.id);
    this.publishFeedback.set(null);
    this.service
      .updateChallengeStatus(
        challenge.id,
        'PUBLISHED',
        undefined,
        { context: inlineErrors() },
        challenge.type,
      )
      .subscribe({
        next: published => {
          const selectionLeavesResults =
            this.selectedChallengeId() === challenge.id && this.activeFilters().status === 'DRAFT';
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
          // Success travels as a toast; the callout above the catalog is for persistent errors.
          this.toast.success(
            this.i18n.t('teacherCatalog.publication.success', { title: challenge.title }),
          );
          this.publishingChallengeId.set(null);
          if (selectionLeavesResults) {
            // The published draft leaves the DRAFT tab and unmounts its panel:
            // clear the dangling selection and move focus to the list top.
            this.selectedChallengeId.set(null);
            this.historyTargetId.set(null);
            this.focusCatalogTop();
          }
          this.itemsResource.reload();
        },
        error: (failure: unknown) => {
          this.publishFeedback.set({
            tone: 'danger',
            message: this.i18n.t(challengePublicationErrorKey(failure)),
          });
          this.publishingChallengeId.set(null);
        },
      });
  }

  openContent(challenge: Challenge): void {
    void this.router.navigate(['/challenges/practical/edit', challenge.id]);
  }

  /** Opens the archive confirmation; it never opens while another archive is running. */
  openDelete(challenge: Challenge): void {
    if (this.archivingChallengeId()) {
      return;
    }
    this.selectedDeleteChallenge.set(challenge);
    this.isDeleteModalOpen.set(true);
  }

  /** The teacher confirmed the archive: the dialog closed and the request started. */
  onArchiveStarted(): void {
    this.archivingChallengeId.set(this.selectedDeleteChallenge()?.id ?? null);
    this.archiveFeedback.set(null);
  }

  /** The teacher cancelled the archive confirmation. */
  onArchiveCancelled(): void {
    this.isDeleteModalOpen.set(false);
    this.selectedDeleteChallenge.set(null);
  }

  /** The archive request failed: announce why and keep the challenge as it was. */
  onArchiveFailed(message: string): void {
    this.archiveFeedback.set({ tone: 'danger', message });
    this.archivingChallengeId.set(null);
    this.isDeleteModalOpen.set(false);
    this.selectedDeleteChallenge.set(null);
  }

  /** Challenges returned by Motor that match the title query. */
  private readonly matchingChallenges = computed<Challenge[]>(() => {
    if (this.itemsResource.error()) return [];
    const response = this.itemsResource.value() ?? this.snapshot();
    // La recuperación de vida no vive en la biblioteca: el backend ya la filtra y esto es la
    // defensa del cliente si el motor todavía no informa `origin`.
    const challenges = (response?.content ?? []).filter(
      challenge => challenge.origin !== 'RECOVERY',
    );
    const search = foldText(this.appliedSearch());
    return search
      ? challenges.filter(challenge => foldText(challenge.title).includes(search))
      : challenges;
  });

  readonly currentChallenges = computed<Challenge[]>(() => {
    const challenges = this.matchingChallenges();
    if (!this.appliedSearch()) return challenges;
    const page = this.page();
    const size = this.activeFilters().size;
    return challenges.slice(page * size, (page + 1) * size);
  });

  /** Active page size, matching the active server request or local search view. */
  readonly pageSize = computed(() => {
    const response = this.itemsResource.value() ?? this.snapshot();
    return this.appliedSearch()
      ? this.activeFilters().size
      : (response?.size ?? this.activeFilters().size);
  });

  /** Server pagination normally; local result pagination while title search is active. */
  readonly paginationInfo = computed(() => {
    const response = this.itemsResource.error()
      ? undefined
      : (this.itemsResource.value() ?? this.snapshot());
    if (this.appliedSearch()) {
      const totalElements = this.matchingChallenges().length;
      return {
        page: this.page(),
        totalElements,
        totalPages: Math.ceil(totalElements / this.activeFilters().size),
      };
    }
    return {
      page: response?.page ?? 0,
      totalElements: response?.totalElements ?? 0,
      totalPages: response?.totalPages ?? 0,
    };
  });

  /** Whether the catalog result is narrowed by any teacher-selected criterion. */
  readonly hasActiveFilters = computed(() => this.activeFilterCount() > 0);

  /** Range behind the pager for either server pages or locally filtered titles. */
  readonly resultSummary = computed(() => {
    const info = this.paginationInfo();
    const size = this.pageSize();
    const count = this.currentChallenges().length;
    return { from: info.page * size + 1, to: info.page * size + count, total: info.totalElements };
  });

  /** Challenge whose marketplace request is in flight. */
  readonly sharingBusyId = signal<string | null>(null);
  /** Outcome of the last marketplace request, announced above the catalog. */
  readonly sharingFeedback = signal<SharingFeedback | null>(null);

  /** Shares a theoretical challenge in the professors' marketplace (G09-HU46). */
  onShare(item: Challenge): void {
    this.runSharing(item, () => this.marketplace.publish(item.id), 'teacherCatalog.sharing.shared');
  }

  /**
   * Asks for confirmation before withdrawing a challenge from the marketplace,
   * since other professors stop finding it there. Never opens while a request runs.
   */
  requestUnshare(item: Challenge): void {
    if (this.sharingBusyId()) return;
    this.unshareCandidate.set(item);
  }

  /** Runs the withdrawal the teacher just confirmed. */
  confirmUnshare(): void {
    const item = this.unshareCandidate();
    this.dismissUnshare();
    if (item) {
      this.onUnshare(item);
    }
  }

  /** Drops the pending withdrawal; the challenge stays shared. */
  dismissUnshare(): void {
    this.unshareCandidate.set(null);
  }

  /**
   * Withdraws a challenge from the professors' marketplace.
   * The template reaches it only through `requestUnshare` and its confirmation.
   */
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
          // Success travels as a toast; the callout above the catalog is for persistent errors.
          this.toast.success(this.i18n.t(successKey, { title: item.title }));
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

  /** Announces the archived challenge and reloads the catalog. */
  onChallengeDeleted(): void {
    const archived = this.selectedDeleteChallenge();
    if (archived) {
      // Success travels as a toast; the callout above the catalog is for persistent errors.
      this.toast.success(this.i18n.t('challengeForm.delete.success', { title: archived.title }));
    }
    this.archivingChallengeId.set(null);
    if (this.selectedChallenge()?.id === archived?.id) {
      this.closeDrawer();
    }
    this.isDeleteModalOpen.set(false);
    this.selectedDeleteChallenge.set(null);

    const filters = this.activeFilters();
    const archivedChallengeLeavesCurrentTab =
      filters.status === 'DRAFT' || filters.status === 'PUBLISHED';
    const shouldStepBack =
      archivedChallengeLeavesCurrentTab && this.currentChallenges().length === 1 && this.page() > 0;

    if (shouldStepBack) {
      const prev = this.page() - 1;
      this.page.set(prev);
      this.activeFilters.update(current => ({ ...current, page: prev }));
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

/** A 409 names why the engine refused the publication; an unknown cause keeps the general text. */
function sharingErrorKey(failure: unknown): string {
  const status = challengeErrorStatus(failure);
  if (status === 409) {
    const reason = challengeErrorReason(failure);
    return isSharingRefusal(reason)
      ? 'teacherCatalog.sharing.refusals.' + reason
      : 'teacherCatalog.sharing.rejected';
  }
  if (status === 403) {
    return 'teacherCatalog.sharing.forbidden';
  }
  return 'teacherCatalog.sharing.error';
}

/** Whether the user asked to reduce motion; reveals and animations stay instant then. */
/** Runs after paint when the DOM is available; a no-op in non-DOM contexts. */
function afterPaint(task: () => void): void {
  if (typeof document === 'undefined' || typeof requestAnimationFrame === 'undefined') {
    return;
  }
  requestAnimationFrame(() => task());
}

/** Minimal escaping for an id interpolated into an attribute selector. */
function escapeAttribute(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}
