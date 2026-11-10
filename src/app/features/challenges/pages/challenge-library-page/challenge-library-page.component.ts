import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericCellName,
  GenericEmptyState,
  GenericDrawer,
  GenericPagination,
  GenericSearchField,
  GenericSkeleton,
  GenericSpinner,
  GenericTitle,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { inlineErrors } from '../../data-access/challenge-error-message';
import { challengeLoadErrorKey } from '../../data-access/challenge-page-errors';
import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge, ChallengeResponse } from '../../types/challenge-response';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import {
  buildPageSizeOptions,
  persistPageSize,
  readPersistedPageSize,
} from '../../../../core/utils/persisted-page-size.util';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../core/utils/persisted-view-mode.util';
import { debouncedText } from '../../utils/debounced-text.util';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { ChallengeDescriptionComponent } from '../../ui/challenge-description/challenge-description.component';

/** `localStorage` key of the cards/list preference of this screen (list-views skill). */
export const LIBRARY_VIEW_KEY = 'tpi.view.challenges.library';

/** `localStorage` key of the page size preference of this screen. */
export const LIBRARY_PAGE_SIZE_KEY = 'tpi.challenges.library.pageSize';

/**
 * Read-only published library. Unsupported cloning deliberately has no handler.
 * Default view is `cards` (visual browsing content); the cards/list choice is
 * remembered per screen and never resets filters, sort, page or selection.
 */
@Component({
  selector: 'app-challenge-library-page',
  imports: [
    ChallengeDescriptionComponent,
    AnnouncePaginationDirective,
    OverlayFocusDirective,
    TPipe,
    GenericBadge,
    GenericButton,
    ErrorStateComponent,
    GenericCard,
    GenericCellName,
    GenericEmptyState,
    GenericDrawer,
    GenericPagination,
    GenericSearchField,
    GenericSkeleton,
    GenericSpinner,
    GenericTitle,
    GenericTable,
    GenericTableCell,
    GenericViewToggle,
  ],
  templateUrl: './challenge-library-page.component.html',
  styleUrl: './challenge-library-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeLibraryPageComponent {
  private readonly service = inject(ChallengesService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly heading = viewChild<unknown, ElementRef<HTMLElement>>('heading', {
    read: ElementRef,
  });
  readonly pageSize = signal(readPersistedPageSize(LIBRARY_PAGE_SIZE_KEY, 8));
  readonly pageSizeOptions = computed(() => buildPageSizeOptions([8, 16, 24, 48], this.pageSize()));
  /** Text typed in the search field. */
  readonly query = signal('');
  /** Title search Motor applies, once typing pauses. */
  readonly appliedQuery = debouncedText(() => this.query());
  /** Zero-based page; a new search always starts again from the first one. */
  readonly page = linkedSignal<string, number>({ source: this.appliedQuery, computation: () => 0 });
  /** Cards by default; the teacher's last choice survives later visits. */
  readonly viewMode = signal<ViewMode>(readPersistedViewMode(LIBRARY_VIEW_KEY, 'cards'));
  readonly selected = signal<Challenge | null>(null);
  readonly resource = this.service.getChallengesResource(
    () => ({
      status: 'PUBLISHED',
      page: this.page(),
      size: this.pageSize(),
      search: this.appliedQuery(),
    }),
    inlineErrors(),
  );
  readonly snapshot = signal<ChallengeResponse | undefined>(undefined);
  /** Challenges of the page Motor returned for the applied search. */
  readonly rows = computed(() => this.snapshot()?.content ?? []);
  readonly tableRows = computed<GenericTableRow[]>(() =>
    this.rows().map(item => ({ id: item.id })),
  );
  readonly rowMap = computed(() => new Map(this.rows().map(item => [item.id, item])));
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['challenge', 'actions'].map(key => ({
      key,
      header: this.i18n.t('challengeLibrary.columns.' + key),
    }));
  });
  /** Motor's 403 arrives as `ApiError` through the interceptor, a raw one as `HttpErrorResponse`. */
  readonly errorKey = computed(() =>
    challengeLoadErrorKey(this.resource.error(), 'challengeLibrary'),
  );

  constructor() {
    effect(() => {
      if (this.resource.hasValue() && !this.resource.error()) {
        this.snapshot.set(this.resource.value());
      }
    });
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  rowFor(row: GenericTableRow): Challenge {
    return this.rowMap().get(String(row['id']))!;
  }

  typeLabel(item: Challenge): string {
    return item.type === 'THEORETICAL' || item.type === 'PRACTICAL'
      ? this.i18n.t('challengeLibrary.types.' + item.type)
      : this.i18n.t('challengeLibrary.unavailable');
  }

  difficultyLabel(item: Challenge): string {
    return ['BASIC', 'MEDIUM', 'ADVANCED'].includes(item.difficulty)
      ? this.i18n.t('challengeLibrary.difficulties.' + item.difficulty)
      : this.i18n.t('challengeLibrary.unavailable');
  }

  /** Switching the layout keeps the filters, the page and the loaded data. */
  setViewMode(mode: ViewMode): void {
    if (mode !== 'cards' && mode !== 'list') return;
    this.viewMode.set(mode);
    persistViewMode(LIBRARY_VIEW_KEY, mode);
  }

  openPreview(item: Challenge): void {
    this.selected.set(item);
  }

  closePreview(): void {
    this.selected.set(null);
  }

  changePage(page: number): void {
    const snapshot = this.snapshot();
    if (
      !snapshot ||
      this.resource.isLoading() ||
      !Number.isInteger(page) ||
      page < 0 ||
      page >= snapshot.totalPages
    )
      return;
    this.selected.set(null);
    this.page.set(page);
  }

  changePageSize(size: number): void {
    if (!Number.isInteger(size) || size <= 0) return;
    this.selected.set(null);
    this.pageSize.set(size);
    persistPageSize(LIBRARY_PAGE_SIZE_KEY, size);
    this.page.set(0);
  }
}
