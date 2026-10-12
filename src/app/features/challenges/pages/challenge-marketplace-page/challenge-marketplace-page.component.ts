import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericSpinner,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { ChallengeMarketplaceService } from '../../data-access/challenge-marketplace.service';
import {
  MARKETPLACE_DIFFICULTIES,
  MarketplaceChallenge,
  MarketplaceDifficultyFilter,
  MarketplacePage,
} from '../../types/challenge-marketplace';
import { ChallengeMarketplaceCardComponent } from '../../ui/challenge-marketplace-card/challenge-marketplace-card.component';
import { ChallengeMarketplacePreviewComponent } from '../../ui/challenge-marketplace-preview/challenge-marketplace-preview.component';

/** `localStorage` key of the cards/list preference of this screen (list-views skill). */
export const MARKETPLACE_VIEW_KEY = 'tpi.view.challenges.marketplace';

/** Page size of the marketplace catalog; the engine accepts up to 100. */
export const MARKETPLACE_PAGE_SIZE = 12;

/** Search debounce, so typing a title does not send one request per keystroke. */
export const MARKETPLACE_SEARCH_DEBOUNCE_MS = 350;

const PREVIEW_ERRORS: Record<number, string> = {
  401: 'forbidden',
  403: 'forbidden',
  404: 'gone',
  409: 'noContent',
  503: 'unavailable',
};

/**
 * Professors' challenge marketplace catalog (G09-HU46, slice F1).
 *
 * Lists the theoretical challenges colleagues shared, newest first, with server-side
 * title and difficulty filters and explicit server pagination. The default layout is
 * `cards` (browsing content); the cards/list choice is remembered per screen.
 * Publishing, withdrawing and copy are separate slices; preview is loaded on demand.
 */
@Component({
  selector: 'app-challenge-marketplace-page',
  imports: [
    OverlayFocusDirective,
    TPipe,
    ChallengeMarketplaceCardComponent,
    ChallengeMarketplacePreviewComponent,
    GenericBreadcrumb,
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericSpinner,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    GenericViewToggle,
  ],
  templateUrl: './challenge-marketplace-page.component.html',
  styleUrl: './challenge-marketplace-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeMarketplacePageComponent {
  private readonly service = inject(ChallengeMarketplaceService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly heading = viewChild<unknown, ElementRef<HTMLElement>>('heading', {
    read: ElementRef,
  });
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  readonly pageSize = MARKETPLACE_PAGE_SIZE;
  /** Zero-based server page. */
  readonly page = signal(0);
  /** Text the professor is typing in the search field. */
  readonly query = signal('');
  /** Title filter actually sent to the server, after the debounce. */
  readonly appliedTitle = signal('');
  readonly difficulty = signal<MarketplaceDifficultyFilter>('ALL');
  /** Cards by default; the professor's last choice survives later visits. */
  readonly viewMode = signal<ViewMode>(readViewMode());

  readonly resource = this.service.getMarketplaceResource(() => ({
    page: this.page(),
    size: this.pageSize,
    title: this.appliedTitle(),
    difficulty: this.difficulty(),
  }));

  /** Active preview identity; undefined keeps the preview endpoint idle. */
  readonly previewId = signal<string | undefined>(undefined);
  /** Loaded only while the professor has selected a publication to preview. */
  readonly preview = this.service.getPreviewResource(() => this.previewId());
  readonly previewData = computed(() =>
    this.preview.hasValue() ? this.preview.value() : undefined,
  );
  readonly previewTitle = computed(
    () =>
      this.previewData()?.title ??
      this.items().find(item => item.id === this.previewId())?.title ??
      '',
  );

  /** Last page that loaded, so a refresh never blanks the list or the pager. */
  readonly snapshot = signal<MarketplacePage | undefined>(undefined);
  readonly items = computed(() => this.snapshot()?.content ?? []);
  readonly hasFilters = computed(() => this.appliedTitle() !== '' || this.difficulty() !== 'ALL');

  readonly tableRows = computed<GenericTableRow[]>(() =>
    this.items().map(item => ({ id: item.id })),
  );
  private readonly itemMap = computed(() => new Map(this.items().map(item => [item.id, item])));
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['challenge', 'author', 'sharedAt', 'version', 'actions'].map(key => ({
      key,
      header: this.i18n.t('challengeMarketplace.columns.' + key),
    }));
  });
  readonly difficultyOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'ALL', label: this.i18n.t('challengeMarketplace.allDifficulties') },
      ...MARKETPLACE_DIFFICULTIES.map(value => ({ value, label: this.difficultyLabel(value) })),
    ];
  });
  readonly breadcrumbs = computed<GenericBreadcrumbItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'catalog', label: this.i18n.t('challengeMarketplace.catalog') },
      { id: 'marketplace', label: this.i18n.t('challengeMarketplace.breadcrumb') },
    ];
  });
  readonly errorKey = computed(() => {
    const error = this.resource.error();
    return error instanceof HttpErrorResponse && error.status === 403
      ? 'challengeMarketplace.forbidden'
      : 'challengeMarketplace.loadError';
  });
  readonly previewErrorKey = computed(() => {
    const error = this.preview.error();
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    return 'challengeMarketplace.preview.errors.' + (PREVIEW_ERRORS[status] ?? 'generic');
  });
  /** Only transient failures offer retry; gone and missing-content states are definitive. */
  readonly previewCanRetry = computed(() => {
    const error = this.preview.error();
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    return ![401, 403, 404, 409].includes(status);
  });

  constructor() {
    effect(() => {
      if (this.resource.hasValue() && !this.resource.error()) {
        this.snapshot.set(this.resource.value());
      }
    });
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  /** Domain item behind a table row. */
  itemFor(row: GenericTableRow): MarketplaceChallenge {
    return this.itemMap().get(String(row['id']))!;
  }

  difficultyLabel(difficulty: string): string {
    return (MARKETPLACE_DIFFICULTIES as readonly string[]).includes(difficulty)
      ? this.i18n.t('challengeMarketplace.difficulties.' + difficulty)
      : this.i18n.t('challengeMarketplace.unavailable');
  }

  /** Publication date in the active language; an unparsable value shows a dash. */
  sharedAtText(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? '—'
      : new Intl.DateTimeFormat(this.i18n.lang() === 'es' ? 'es-AR' : 'en-GB', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        }).format(date);
  }

  /** Debounces the title search and restarts from the first page once it is applied. */
  onQueryChange(value: string): void {
    this.query.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.applySearch(), MARKETPLACE_SEARCH_DEBOUNCE_MS);
  }

  /** Applies the typed title right away (Enter, clear button or the debounce). */
  applySearch(): void {
    clearTimeout(this.searchTimer);
    const title = this.query().trim();
    if (title === this.appliedTitle()) {
      return;
    }
    this.appliedTitle.set(title);
    this.page.set(0);
  }

  onDifficultyChange(value: string): void {
    const difficulty = isDifficultyFilter(value) ? value : 'ALL';
    if (difficulty === this.difficulty()) {
      return;
    }
    this.difficulty.set(difficulty);
    this.page.set(0);
  }

  clearFilters(): void {
    clearTimeout(this.searchTimer);
    this.query.set('');
    this.appliedTitle.set('');
    this.difficulty.set('ALL');
    this.page.set(0);
  }

  /** Moves to another server page; ignores out-of-range pages and clicks while loading. */
  changePage(page: number): void {
    const snapshot = this.snapshot();
    if (
      !snapshot ||
      this.resource.isLoading() ||
      !Number.isInteger(page) ||
      page < 0 ||
      page >= snapshot.totalPages
    ) {
      return;
    }
    this.page.set(page);
  }

  /** Switching the layout keeps the filters, the page and the loaded data. */
  setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    try {
      localStorage.setItem(MARKETPLACE_VIEW_KEY, mode);
    } catch {
      // The layout still works when browser storage is unavailable.
    }
  }

  onBreadcrumbClick(item: GenericBreadcrumbItem): void {
    if (item.id === 'catalog') {
      void this.router.navigate(['/challenges']);
    }
  }

  /** Opens the read-only preview for the selected marketplace item. */
  openPreview(challenge: MarketplaceChallenge): void {
    this.previewId.set(challenge.id);
  }

  /** Closes the preview and cancels its reactive resource request. */
  closePreview(): void {
    this.previewId.set(undefined);
  }
}

function readViewMode(): ViewMode {
  try {
    return localStorage.getItem(MARKETPLACE_VIEW_KEY) === 'list' ? 'list' : 'cards';
  } catch {
    return 'cards';
  }
}

function isDifficultyFilter(value: string): value is MarketplaceDifficultyFilter {
  return value === 'ALL' || (MARKETPLACE_DIFFICULTIES as readonly string[]).includes(value);
}
