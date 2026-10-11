import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericEmptyState,
  GenericIcon,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericSwitch,
  GenericTabItem,
  GenericTabs,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { AuthService } from '../../../../core/auth/auth.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import { MyCohortSummary } from '../../../courses/data-access/course-cohort.models';
import { ChallengesService } from '../../data-access/challenges.service';
import { StudentChallengesService } from '../../data-access/student-challenges.service';
import { Challenge } from '../../types/challenge-response';
import { ChallengeFilters, DEFAULT_CHALLENGE_FILTERS } from '../../types/challenge-filters';
import { StudentChallengeItem } from '../../types/student-challenges.models';
import { TeacherCatalogTableComponent } from '../../ui/teacher-catalog-table/teacher-catalog-table.component';
import { ChallengeSidePanelComponent } from '../../ui/challenge-side-panel/challenge-side-panel.component';
import { ChallengeDeleteModalComponent } from '../../components/challenge-delete-modal/challenge-delete-modal.component';
import { StudentChallengesComponent } from '../../ui/student-challenges/student-challenges.component';

@Component({
  selector: 'app-challenge-list-page',
  standalone: true,
  imports: [
    GenericEmptyState,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericIcon,
    GenericSkeleton,
    TeacherCatalogTableComponent,
    ChallengeSidePanelComponent,
    ChallengeDeleteModalComponent,
    StudentChallengesComponent,
    GenericTitle,
    GenericTabs,
    GenericSearchField,
    GenericSelect,
    GenericPagination,
    GenericSwitch,
    TPipe,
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
  private readonly studentService = inject(StudentChallengesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly tableArea = viewChild<ElementRef<HTMLElement>>('tableArea');

  /**
   * Students see the enrolled-cohorts challenge view; teachers and admins
   * see the teacher catalogue board.
   */
  readonly isStudentView = computed(
    () => (this.auth.currentUser()?.role ?? '').toUpperCase() === 'STUDENT',
  );

  readonly studentCohorts = signal<MyCohortSummary[]>([]);
  readonly studentChallenges = signal<StudentChallengeItem[]>([]);
  readonly isStudentLoading = signal<boolean>(true);
  readonly studentError = signal<string | null>(null);

  /** Authoring actions need the challenge author: the engine rejects anyone else. */
  readonly currentUserId = computed(() => this.auth.currentUser()?.id ?? null);
  readonly isAdmin = this.tokenStore.isAdmin;

  readonly activeFilters = signal<ChallengeFilters>({ ...DEFAULT_CHALLENGE_FILTERS, size: 4 });
  readonly material = signal('ALL');
  readonly filtersOpen = signal(false);

  readonly selectedChallenge = signal<Challenge | null>(null);
  readonly activeDrawerTab = signal<'details' | 'history'>('details');
  readonly selectedChallengeId = computed(() => this.selectedChallenge()?.id ?? null);

  readonly versionsResource = this.service.getChallengeVersionsResource(
    () => this.selectedChallengeId() ?? undefined,
  );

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
        a.difficulty === b.difficulty &&
        a.includeArchived === b.includeArchived,
    },
  );

  readonly itemsResource = this.service.getChallengesResource(this.serverFilters);

  constructor() {
    effect(() => {
      const current = this.itemsResource.value();
      const page = this.activeFilters().page;
      if (current && current.totalPages > 0 && page >= current.totalPages) {
        this.setPage(current.totalPages - 1);
      }
    });

    // The side panel is as tall as the table itself.
    afterNextRender(() => {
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
      this.destroyRef.onDestroy(() => observer.disconnect());
    });

    if (this.isStudentView()) {
      this.loadStudentData();
    }
  }

  loadStudentData(): void {
    this.isStudentLoading.set(true);
    this.studentError.set(null);
    this.studentService.getStudentCohorts().subscribe({
      next: cohorts => {
        this.studentCohorts.set(cohorts);
        this.studentService.getStudentChallenges(cohorts).subscribe({
          next: challenges => {
            this.studentChallenges.set(challenges);
            this.isStudentLoading.set(false);
          },
          error: () => {
            this.studentError.set('Error al cargar desafíos');
            this.isStudentLoading.set(false);
          },
        });
      },
      error: () => {
        this.studentError.set('Error al cargar comisiones');
        this.isStudentLoading.set(false);
      },
    });
  }

  onOpenStudentChallenge(challenge: StudentChallengeItem): void {
    this.studentService.openChallenge(challenge);
  }

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'ALL', label: this.i18n.t('teacherCatalog.all') },
      { id: 'DRAFT', label: this.i18n.t('teacherCatalog.drafts') },
      { id: 'PUBLISHED', label: this.i18n.t('teacherCatalog.published') },
      { id: 'ARCHIVED', label: this.i18n.t('teacherCatalog.archived') },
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
    this.activeFilters.update(current => ({
      ...current,
      status: status as ChallengeFilters['status'],
      page: 0,
    }));
  }

  setType(type: string): void {
    if (!['ALL', 'PRACTICAL', 'THEORETICAL'].includes(type)) return;
    this.activeFilters.update(current => ({
      ...current,
      type: type as ChallengeFilters['type'],
      page: 0,
    }));
  }

  setDifficulty(difficulty: string): void {
    if (!['ALL', 'BASIC', 'MEDIUM', 'ADVANCED'].includes(difficulty)) return;
    this.activeFilters.update(current => ({
      ...current,
      difficulty: difficulty as ChallengeFilters['difficulty'],
      page: 0,
    }));
  }

  setPage(page: number): void {
    if (Number.isInteger(page) && page >= 0 && page < this.paginationInfo().totalPages) {
      this.activeFilters.update(current => ({ ...current, page }));
    }
  }

  updateFilters(partial: Partial<ChallengeFilters>): void {
    this.activeFilters.update(current => ({ ...current, ...partial }));
  }

  readonly activeFilterCount = computed(() => {
    const filters = this.activeFilters();
    return [
      filters.type !== 'ALL',
      filters.difficulty !== 'ALL',
      filters.mandatoryOnly,
      this.material() !== 'ALL',
    ].filter(Boolean).length;
  });

  toggleFilters(): void {
    this.filtersOpen.update(open => !open);
  }

  resetFilters(): void {
    this.activeFilters.set({ ...DEFAULT_CHALLENGE_FILTERS, size: 4 });
    this.material.set('ALL');
  }

  openDrawerDetails(challenge: Challenge): void {
    this.selectedChallenge.set(challenge);
    this.activeDrawerTab.set('details');
  }

  openDrawerHistory(challenge: Challenge): void {
    this.selectedChallenge.set(challenge);
    this.activeDrawerTab.set('history');
  }

  closeDrawer(): void {
    this.selectedChallenge.set(null);
  }

  openDetail(challenge: Challenge): void {
    void this.router.navigate(['/challenges', challenge.id]);
  }

  /** Publishing lives in its own panel of the edition page. */
  openPublish(challenge: Challenge): void {
    void this.router.navigate(['/challenges', challenge.id], { queryParams: { tab: 'publish' } });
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

  openCreatePage(): void {
    void this.router.navigate(['/challenges/new']);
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

  /** Opens the contextual history in the side drawer. */
  onHistoryRequested(selectedChallenge: Challenge): void {
    this.openDrawerHistory(selectedChallenge);
  }
}
