import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericDataList,
  GenericEmptyState,
  GenericFilter,
  GenericFilterGroup,
  GenericFilterSelection,
  GenericIcon,
  GenericPagination,
  GenericSearchField,
  GenericSegmented,
  GenericSelect,
  GenericSkeleton,
  GenericTooltip,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { errorStatus } from '../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../core/organization/organization-route.util';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { foldText } from '../../../../core/utils/fold-text';
import { ListFilterBarComponent } from '../../../../shared/ui/list-filter-bar/list-filter-bar.component';

import { helpCenterGuides } from '../../data-access/help-center-catalog';
import {
  availableHelpGuides,
  guideAreas,
  guideSteps,
  HelpGuide,
  normalizeHelpSearch,
} from '../../data-access/help-guides';
import { HelpManualService } from '../../data-access/help-manual.service';
import { HELP_FROM_MANUAL } from '../../data-access/help-source.config';
import { helpScreenRoute } from '../../data-access/help-screen-routes';
import { resolveHelpScreenPath } from '../../data-access/resolve-help-screen-path';
import { HelpArticleComponent } from '../../ui/help-article/help-article.component';
import { HelpGuideCardComponent } from '../../ui/help-guide-card/help-guide-card.component';
import { HelpGuideRowComponent } from '../../ui/help-guide-row/help-guide-row.component';
import {
  HelpChapterToggle,
  HelpChapterView,
  HelpGuideListComponent,
} from '../../ui/help-guide-list/help-guide-list.component';
import { HelpPreviewComponent } from '../../ui/help-preview/help-preview.component';

/** Key of the category group in the filter of the bar. */
const CATEGORY_FILTER = 'category';
const VIEW_STORAGE_KEY = 'tpi.view.help.center';
const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

type CatalogView = 'cards' | 'list';

/** Loads the stored catalog view, if it is valid. */
function readStoredView(): CatalogView | null {
  try {
    const value = globalThis.localStorage?.getItem(VIEW_STORAGE_KEY);
    return value === 'cards' || value === 'list' ? value : null;
  } catch {
    return null;
  }
}

/** Persists the catalog view choice. */
function writeStoredView(view: CatalogView): void {
  try {
    globalThis.localStorage?.setItem(VIEW_STORAGE_KEY, view);
  } catch {
    /* storage may be unavailable */
  }
}

@Component({
  selector: 'app-help-center-page',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericDataList,
    GenericEmptyState,
    GenericFilter,
    GenericIcon,
    GenericPagination,
    GenericSearchField,
    GenericSegmented,
    GenericSelect,
    GenericSkeleton,
    GenericTooltip,
    GenericViewToggle,
    TPipe,
    HelpGuideListComponent,
    HelpArticleComponent,
    ErrorStateComponent,
    HelpPreviewComponent,
    HelpGuideCardComponent,
    HelpGuideRowComponent,
    ListFilterBarComponent,
  ],
  templateUrl: './help-center-page.component.html',
  styleUrl: './help-center-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpCenterPageComponent {
  private readonly permissions = inject(PermissionsService);
  private readonly i18n = inject(I18nPort);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly manual = inject(HelpManualService);
  private readonly params = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('heading');
  private previousArticle: string | null = null;

  readonly query = signal('');
  /** What the filter of the bar has selected, by group: only categories for now. */
  readonly filters = signal<GenericFilterSelection>({});
  readonly challengeGuideSteps = [0, 1, 2, 3, 4] as const;
  readonly commonRuleSteps = [0, 1, 2, 3, 4, 5, 6, 7] as const;
  readonly challengeSubsteps = {
    theoretical: [0, 1, 2, 3],
    practical: [0, 1, 2, 3, 4, 5, 6],
  } as const;
  readonly challengeOptionIds = {
    theoretical: [0, 1, 2, 3, 4, 5, 6, 7],
    practical: [0, 1, 2, 3],
  } as const;
  readonly challengeType = signal<'theoretical' | 'practical'>('theoretical');
  readonly challengeTypeOptions = computed(() => [
    {
      value: 'theoretical',
      label: this.i18n.t('helpCenter.guides.create-challenge.theoretical.title'),
    },
    {
      value: 'practical',
      label: this.i18n.t('helpCenter.guides.create-challenge.practical.title'),
    },
  ]);
  readonly commonRules = computed(() =>
    this.commonRuleSteps.map(rule => ({
      label: this.i18n.t(`helpCenter.guides.create-challenge.sharedRules.steps.${rule}.title`),
      value: this.i18n.t(`helpCenter.guides.create-challenge.sharedRules.steps.${rule}.body`),
    })),
  );
  readonly guides = computed(() =>
    availableHelpGuides(capability => this.permissions.can(capability)),
  );
  readonly articleId = computed(() => this.params().get('article'));
  readonly article = computed(() => this.guides().find(guide => guide.id === this.articleId()));
  /** What a screen guide lists under "what you will find": each area of the screen it explains. */
  readonly screenAreas = computed(() => {
    const guide = this.article();
    return guide
      ? guideAreas(guide).map(area => ({
          label: this.i18n.t(`helpCenter.guides.${guide.id}.areas.${area}.title`),
          value: this.i18n.t(`helpCenter.guides.${guide.id}.areas.${area}.body`),
        }))
      : [];
  });
  readonly categories = computed(() => [...new Set(this.guides().map(guide => guide.category))]);
  /** Categories the filter keeps; none means every category. */
  readonly selectedCategories = computed(() => this.filters()[CATEGORY_FILTER] ?? []);
  /** The filter offers the categories of the guides the account can read, in catalog order. */
  readonly filterGroups = computed<GenericFilterGroup[]>(() => [
    {
      key: CATEGORY_FILTER,
      label: this.i18n.t('helpCenter.filters.category'),
      options: this.manualMode
        ? (this.manualIndex.value()?.groups ?? []).map(group => ({
            value: String(group.number),
            label: group.title,
          }))
        : this.categories().map(category => ({
            value: category,
            label: this.i18n.t(`helpCenter.categories.${category}.title`),
          })),
    },
  ]);
  /** Search and each selected category count as one active filter of the bar. */
  readonly activeFilterCount = computed(
    () => this.selectedCategories().length + (this.query().trim() ? 1 : 0),
  );
  readonly isFiltering = computed(() => this.activeFilterCount() > 0);
  readonly results = computed(() => {
    const query = normalizeHelpSearch(this.query());
    return this.guides().filter(guide => {
      const text = [
        'title',
        'goal',
        'tip',
        ...this.stepsOf(guide).flatMap(step => [`steps.${step}.title`, `steps.${step}.body`]),
        ...(guide.screen
          ? [
              'location',
              ...guideAreas(guide).flatMap(area => [`areas.${area}.title`, `areas.${area}.body`]),
            ]
          : []),
        ...(guide.id === 'create-challenge'
          ? [
              'typeSelector.label',
              ...this.commonRuleSteps.flatMap(step => [
                `sharedRules.steps.${step}.title`,
                `sharedRules.steps.${step}.body`,
              ]),
              'theoretical.title',
              ...this.challengeOptionIds.theoretical.flatMap(option => [
                `theoretical.options.${option}.label`,
                `theoretical.options.${option}.description`,
              ]),
              ...this.challengeSubsteps.theoretical.flatMap(step => [
                `theoretical.steps.${step}.title`,
                `theoretical.steps.${step}.body`,
              ]),
              'practical.title',
              ...this.challengeOptionIds.practical.flatMap(option => [
                `practical.options.${option}.label`,
                `practical.options.${option}.description`,
              ]),
              ...this.challengeSubsteps.practical.flatMap(step => [
                `practical.steps.${step}.title`,
                `practical.steps.${step}.body`,
              ]),
            ]
          : []),
      ]
        .map(key => this.i18n.t(`helpCenter.guides.${guide.id}.${key}`))
        .concat(this.i18n.t(`helpCenter.categories.${guide.category}.title`))
        .join(' ');
      const categories = this.selectedCategories();
      return (
        (!categories.length || categories.includes(guide.category)) &&
        normalizeHelpSearch(text).includes(query)
      );
    });
  });
  /** The results under the title of their category, in catalog order; empty categories go away. */
  readonly resultGroups = computed(() =>
    this.categories()
      .map(category => ({
        category,
        guides: this.results().filter(guide => guide.category === category),
      }))
      .filter(group => group.guides.length > 0),
  );

  /** How the guides are shown; the list reads better for a long manual. */
  readonly layout = signal<ViewMode>('list');
  /** Chapters the person closed. Searching never writes here, so clearing the search restores it. */
  private readonly closedChapters = signal<ReadonlySet<string>>(new Set());
  /** The chapters as the list draws them: title, and each guide with its purpose. */
  private readonly localChapters = computed<readonly HelpChapterView[]>(() =>
    this.resultGroups().map(group => ({
      key: group.category,
      title: this.i18n.t(`helpCenter.categories.${group.category}.title`),
      guides: group.guides.map(guide => ({
        id: guide.id,
        number: null,
        title: this.i18n.t(`helpCenter.guides.${guide.id}.title`),
        purpose: this.i18n.t(`helpCenter.guides.${guide.id}.goal`),
      })),
    })),
  );
  /** True when the guides come from the manual of the audience instead of the hand-written ones. */
  readonly manualMode = inject(HELP_FROM_MANUAL);
  private readonly manualIndex = this.manual.index();
  readonly manualDetail = this.manual.detail(() => this.articleId());
  readonly manualInfo = computed(() => this.manualIndex.value()?.manual ?? null);
  /** What the manual list is doing: the page tells every failure itself, never the toast. */
  readonly manualState = computed<'loading' | 'ready' | 'empty' | 'forbidden' | 'failed'>(() => {
    const index = this.manualIndex;
    if (index.error()) return errorStatus(index.error()) === 403 ? 'forbidden' : 'failed';
    if (index.isLoading() && !index.hasValue()) return 'loading';
    return index.value()?.manual ? 'ready' : 'empty';
  });
  readonly manualArticleState = computed<'loading' | 'ready' | 'notFound' | 'forbidden' | 'failed'>(
    () => {
      const detail = this.manualDetail;
      if (detail.error()) {
        const status = errorStatus(detail.error());
        return status === 404 ? 'notFound' : status === 403 ? 'forbidden' : 'failed';
      }
      return detail.hasValue() ? 'ready' : 'loading';
    },
  );
  /** Route of the screen the open manual guide describes, inside the organization of the URL. */
  readonly manualScreenPath = computed(() => {
    const detail = this.manualDetail.value();
    // The backend's route first; the local table only while it does not send one.
    const route = detail
      ? (resolveHelpScreenPath(detail.route) ??
        helpScreenRoute(detail.manual.audience, detail.number))
      : null;
    return route ? this.screenPath(route) : null;
  });
  /** The guides' text comes from the manual, in Spanish only. */
  readonly spanishOnly = computed(() => this.manualMode && this.i18n.lang() !== 'es');
  private readonly manualChapters = computed<readonly HelpChapterView[]>(() => {
    const query = normalizeHelpSearch(this.query());
    const selected = this.selectedCategories();
    return (this.manualIndex.value()?.groups ?? [])
      .filter(group => !selected.length || selected.includes(String(group.number)))
      .map(group => ({
        key: String(group.number),
        title: group.title,
        guides: group.features
          .filter(feature =>
            normalizeHelpSearch(
              `${feature.number} ${feature.title} ${feature.purpose} ${group.title}`,
            ).includes(query),
          )
          .map(feature => ({
            id: feature.number,
            number: feature.number,
            title: feature.title,
            purpose: feature.purpose,
          })),
      }))
      .filter(chapter => chapter.guides.length > 0);
  });
  readonly chapters = computed<readonly HelpChapterView[]>(() =>
    this.manualMode ? this.manualChapters() : this.localChapters(),
  );
  /** Guides the list shows after search and filters. */
  readonly visibleCount = computed(() =>
    this.chapters().reduce((total, chapter) => total + chapter.guides.length, 0),
  );
  readonly hasContent = computed(() =>
    this.manualMode ? this.manualState() === 'ready' : this.guides().length > 0,
  );

  /** A search shows every chapter that has a match, even one the person had closed. */
  readonly openChapterKeys = computed<ReadonlySet<string>>(() => {
    const searching = this.query().trim() !== '';
    const closed = this.closedChapters();
    return new Set(
      this.chapters()
        .map(chapter => chapter.key)
        .filter(key => searching || !closed.has(key)),
    );
  });

  // ── Spec catalog view (local index, no article) ───────────────────────
  readonly catalogGuides = helpCenterGuides();
  readonly catalogView = signal<CatalogView>(this.initialCatalogView());
  readonly catalogQuery = signal('');
  readonly catalogSearch = signal('');
  readonly catalogPage = signal(0);
  readonly catalogPageSize = signal<number>(10);
  readonly catalogLoading = signal(false);
  readonly catalogLoadError = signal(false);
  readonly pageSizeOptions = [...PAGE_SIZE_OPTIONS];

  readonly catalogFiltered = computed(() => {
    const query = foldText(this.catalogSearch());
    return this.catalogGuides.filter(guide =>
      foldText(`${guide.title} ${guide.description}`).includes(query),
    );
  });
  readonly catalogTotal = computed(() => this.catalogFiltered().length);
  readonly catalogVisible = computed(() => {
    const start = this.catalogPage() * this.catalogPageSize();
    return this.catalogFiltered().slice(start, start + this.catalogPageSize());
  });
  readonly catalogRangeStart = computed(() =>
    this.catalogTotal() === 0 ? 0 : this.catalogPage() * this.catalogPageSize() + 1,
  );
  readonly catalogRangeEnd = computed(() =>
    Math.min((this.catalogPage() + 1) * this.catalogPageSize(), this.catalogTotal()),
  );
  readonly catalogFilteredOut = computed(
    () => this.catalogSearch().trim() !== '' && this.catalogTotal() === 0,
  );
  readonly showCatalog = computed(() => !this.manualMode && !this.articleId() && !this.article());

  constructor() {
    let searchTimer: ReturnType<typeof setTimeout> | undefined;
    effect(onCleanup => {
      const value = this.catalogQuery();
      searchTimer = setTimeout(() => this.catalogSearch.set(value), 250);
      onCleanup(() => clearTimeout(searchTimer));
    });
    effect(() => {
      this.catalogSearch();
      this.catalogPageSize();
      untracked(() => this.catalogPage.set(0));
    });
    effect(() => {
      const total = this.catalogTotal();
      const size = this.catalogPageSize();
      const maxPage = Math.max(0, Math.ceil(total / size) - 1);
      if (this.catalogPage() > maxPage) {
        untracked(() => this.catalogPage.set(maxPage));
      }
    });
    effect(() => {
      const view = this.catalogView();
      writeStoredView(view);
      const current = this.params().get('vista');
      if ((view === 'list' ? 'lista' : 'tarjetas') !== (current ?? 'tarjetas')) {
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { vista: view === 'list' ? 'lista' : null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      }
    });
    afterRenderEffect(() => {
      const article = this.articleId();
      const heading = this.heading();
      if (article !== this.previousArticle && heading) {
        heading.nativeElement.focus();
        this.previousArticle = article;
      }
    });
  }

  /** Numbered steps of a guide: the challenge guide keeps its own five. */
  stepsOf(guide: HelpGuide): readonly number[] {
    return guide.id === 'create-challenge' ? this.challengeGuideSteps : guideSteps(guide);
  }

  /** Route of the screen a guide explains, inside the organization of the URL when there is one. */
  screenPath(route: string): string {
    return scopeOrganizationPath(organizationPathPrefix(this.router.url), route);
  }

  toggleChapter(change: HelpChapterToggle): void {
    // While searching every chapter with matches stays open, so a toggle is not the person's choice.
    if (this.query().trim()) return;
    this.closedChapters.update(closed => {
      const next = new Set(closed);
      if (change.open) next.delete(change.key);
      else next.add(change.key);
      return next;
    });
  }

  /** True while every chapter shown is open: the single button then offers to collapse. */
  readonly allOpen = computed(() => this.openChapterKeys().size === this.chapters().length);
  readonly isSearching = computed(() => this.query().trim() !== '');

  /** One button for both directions: it does the opposite of what the list shows now. */
  toggleAll(): void {
    this.closedChapters.set(
      this.allOpen() ? new Set(this.chapters().map(chapter => chapter.key)) : new Set(),
    );
  }

  reloadManual(): void {
    this.manualIndex.reload();
    this.manualDetail.reload();
  }

  clearFilters(): void {
    this.query.set('');
    this.filters.set({});
  }

  clearCatalogSearch(): void {
    this.catalogQuery.set('');
    this.catalogSearch.set('');
  }

  retryCatalog(): void {
    this.catalogLoadError.set(false);
  }

  setCatalogView(view: ViewMode): void {
    this.catalogView.set(view === 'list' ? 'list' : 'cards');
  }

  private initialCatalogView(): CatalogView {
    const param = this.params().get('vista');
    if (param === 'lista') return 'list';
    if (param === 'tarjetas') return 'cards';
    return readStoredView() ?? 'cards';
  }
}
