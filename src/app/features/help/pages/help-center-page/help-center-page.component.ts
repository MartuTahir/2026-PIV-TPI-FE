import { NgTemplateOutlet } from '@angular/common';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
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
  GenericSearchField,
  GenericSegmented,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { primaryRole } from '../../../../core/layout/navigation/navigation';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../core/organization/organization-route.util';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ListFilterBarComponent } from '../../../../shared/ui/list-filter-bar/list-filter-bar.component';

import {
  availableHelpGuides,
  guideAreas,
  guideSteps,
  HelpGuide,
  normalizeHelpSearch,
} from '../../data-access/help-guides';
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
    GenericSearchField,
    GenericSegmented,
    TPipe,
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
  readonly categories = computed(() => [...new Set(this.guides().map(guide => guide.category))]);
  /** Categories the filter keeps; none means every category. */
  readonly selectedCategories = computed(() => this.filters()[CATEGORY_FILTER] ?? []);
  /** The filter offers the categories of the guides the account can read, in catalog order. */
  readonly filterGroups = computed<GenericFilterGroup[]>(() => [
    {
      key: CATEGORY_FILTER,
      label: this.i18n.t('helpCenter.filters.category'),
      options: this.categories().map(category => ({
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

  constructor() {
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

  clearFilters(): void {
    this.query.set('');
    this.filters.set({});
  }
}
