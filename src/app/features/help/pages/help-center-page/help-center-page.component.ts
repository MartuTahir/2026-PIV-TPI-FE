import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  signal,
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
  GenericSkeleton,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { errorStatus } from '../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { primaryRole } from '../../../../core/layout/navigation/navigation';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../core/organization/organization-route.util';
import { PAGE_SIZE_OPTIONS, persistedViewPageSize } from '../../../../core/pagination/pagination';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ListFilterBarComponent } from '../../../../shared/ui/list-filter-bar/list-filter-bar.component';

import {
  availableHelpGuides,
  guideAreas,
  guideIcon,
  guideScheme,
  guideSteps,
  guideTone,
  HelpGuide,
  normalizeHelpSearch,
} from '../../data-access/help-guides';
import { HelpManualService } from '../../data-access/help-manual.service';
import { HELP_FROM_MANUAL } from '../../data-access/help-source.config';
import { helpScreenRoute } from '../../data-access/help-screen-routes';
import { resolveHelpScreenPath } from '../../data-access/resolve-help-screen-path';
import { HelpArticleComponent } from '../../ui/help-article/help-article.component';
import {
  HelpChapterToggle,
  HelpChapterView,
  HelpGuideItemView,
  HelpGuideListComponent,
} from '../../ui/help-guide-list/help-guide-list.component';
import { HelpGuideArtComponent } from '../../ui/help-guide-art/help-guide-art.component';
import { HelpHeroComponent } from '../../ui/help-hero/help-hero.component';
import { HelpPreviewComponent } from '../../ui/help-preview/help-preview.component';

/** Key of the category group in the filter of the bar. */
const CATEGORY_FILTER = 'category';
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
    GenericSkeleton,
    GenericViewToggle,
    TPipe,
    HelpGuideArtComponent,
    HelpGuideListComponent,
    HelpHeroComponent,
    HelpArticleComponent,
    ErrorStateComponent,
    HelpPreviewComponent,
    ListFilterBarComponent,
  ],
  templateUrl: './help-center-page.component.html',
  styleUrl: './help-center-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpCenterPageComponent {
  private readonly permissions = inject(PermissionsService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly userRole = computed(() => primaryRole(this.tokenStore.roles()));
  private readonly i18n = inject(I18nPort);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly manual = inject(HelpManualService);
  private readonly params = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('heading');
  private readonly listTop = viewChild<ElementRef<HTMLElement>>('listTop');
  private previousArticle: string | null = null;

  /** Tint, icon and illustration of a guide, for the art of its hero. */
  readonly guideTone = guideTone;
  readonly guideIcon = guideIcon;
  readonly guideScheme = guideScheme;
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
    availableHelpGuides(capability => this.permissions.can(capability), this.userRole()),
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
  /** Chapters the manual filter keeps; none means every chapter. Only the manual has chapters. */
  readonly selectedCategories = computed(() => this.filters()[CATEGORY_FILTER] ?? []);
  /** The manual's filter offers its chapters. */
  readonly filterGroups = computed<GenericFilterGroup[]>(() => [
    {
      key: CATEGORY_FILTER,
      label: this.i18n.t('helpCenter.filters.category'),
      options: (this.manualIndex.value()?.groups ?? []).map(group => ({
        value: String(group.number),
        label: group.title,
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
      return normalizeHelpSearch(text).includes(query);
    });
  });

  /**
   * How the guides are shown: cards for the short catalog of hand-written guides, the list for a
   * long manual.
   */
  readonly layout = signal<ViewMode>(inject(HELP_FROM_MANUAL) ? 'list' : 'cards');
  /** Guides per page; each layout remembers its own size (12 cards, 10 rows by default). */
  readonly pageSize = persistedViewPageSize(() => this.layout(), 'help.center');
  readonly pageSizeOptions = computed(
    () => PAGE_SIZE_OPTIONS[this.layout() === 'cards' ? 'cards' : 'list'],
  );
  /** Zero-based page; a new search or page size (which includes switching layout) goes back to 0. */
  readonly page = linkedSignal<{ query: string; size: number }, number>({
    source: () => ({ query: this.query(), size: this.pageSize() }),
    computation: () => 0,
  });
  /** The results as the list draws them: title and purpose, with the tint and art of each guide. */
  private readonly guideItems = computed<readonly HelpGuideItemView[]>(() =>
    this.results().map(guide => ({
      id: guide.id,
      number: null,
      title: this.i18n.t(`helpCenter.guides.${guide.id}.title`),
      purpose: this.i18n.t(`helpCenter.guides.${guide.id}.goal`),
      tone: guideTone(guide),
      icon: guideIcon(guide),
      scheme: guideScheme(guide),
    })),
  );
  /**
   * The page the list and the pager show. The results can shrink with no new search (the language
   * or the permissions change), so it never goes past the last page that still exists.
   */
  readonly currentPage = computed(() => {
    const lastPage = Math.max(0, Math.ceil(this.results().length / this.pageSize()) - 1);
    return Math.min(this.page(), lastPage);
  });
  /** The guides of the current page. */
  readonly pagedGuides = computed(() => {
    const start = this.currentPage() * this.pageSize();
    return this.guideItems().slice(start, start + this.pageSize());
  });
  /**
   * Chapters the person opened: the list starts closed, so a long manual reads as an index.
   * Searching never writes here, so clearing the search restores it.
   */
  private readonly openedChapters = signal<ReadonlySet<string>>(new Set());
  /** Chapters closed during one search; a new search opens every match again. */
  private readonly closedWhileSearching = signal<{
    readonly query: string;
    readonly keys: ReadonlySet<string>;
  }>({ query: '', keys: new Set() });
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
  /** The chapters of the manual; the hand-written guides are a flat list, with no chapters. */
  readonly chapters = computed<readonly HelpChapterView[]>(() =>
    this.manualMode ? this.manualChapters() : [],
  );
  /** Guides the list shows after search and filters. */
  readonly visibleCount = computed(() =>
    this.chapters().reduce((total, chapter) => total + chapter.guides.length, 0),
  );
  readonly hasContent = computed(() =>
    this.manualMode ? this.manualState() === 'ready' : this.guides().length > 0,
  );

  /**
   * Without a search, only the chapters the person opened. A search opens every chapter that has a
   * match; closing one lasts until the search changes.
   */
  readonly openChapterKeys = computed<ReadonlySet<string>>(() => {
    const keys = this.chapters().map(chapter => chapter.key);
    const query = this.query().trim();
    if (!query) {
      const opened = this.openedChapters();
      return new Set(keys.filter(key => opened.has(key)));
    }
    const searched = this.closedWhileSearching();
    const closed = searched.query === query ? searched.keys : new Set<string>();
    return new Set(keys.filter(key => !closed.has(key)));
  });

  constructor() {
    inject(BreadcrumbService).bindPageCrumbs(() => {
      const id = this.articleId();
      if (!id) return [];
      const title = this.manualMode
        ? this.manualDetail.value()?.title
        : this.article()
          ? this.i18n.t(`helpCenter.guides.${id}.title`)
          : null;
      return title ? [{ label: title }] : [];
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

  /**
   * Changing only the page puts the focus back at the top of the list. A new page size also sends
   * the pager back to page 0, right before the size itself, so the focus waits a microtask and stays
   * on the size picker when the size changed too.
   */
  goToPage(page: number): void {
    const size = this.pageSize();
    this.page.set(page);
    queueMicrotask(() => {
      if (this.pageSize() === size) this.listTop()?.nativeElement.focus();
    });
  }

  toggleChapter(change: HelpChapterToggle): void {
    const toggle = (closed: ReadonlySet<string>): ReadonlySet<string> => {
      const next = new Set(closed);
      if (change.open) next.delete(change.key);
      else next.add(change.key);
      return next;
    };
    // A toggle while searching only lasts for that search, so clearing it restores the person's choice.
    const query = this.query().trim();
    if (query) {
      this.closedWhileSearching.update(state => ({
        query,
        keys: toggle(state.query === query ? state.keys : new Set()),
      }));
      return;
    }
    this.openedChapters.update(opened => {
      const next = new Set(opened);
      if (change.open) next.add(change.key);
      else next.delete(change.key);
      return next;
    });
  }

  /** True while every chapter shown is open: the single button then offers to collapse. */
  readonly allOpen = computed(() => this.openChapterKeys().size === this.chapters().length);
  readonly isSearching = computed(() => this.query().trim() !== '');

  /** One button for both directions: it does the opposite of what the list shows now. */
  toggleAll(): void {
    this.openedChapters.set(
      this.allOpen() ? new Set() : new Set(this.chapters().map(chapter => chapter.key)),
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
}
