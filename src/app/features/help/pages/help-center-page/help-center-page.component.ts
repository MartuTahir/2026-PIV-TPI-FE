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
import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericDataList,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericSearchField,
  GenericSegmented,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';

import { availableHelpGuides, normalizeHelpSearch } from '../../data-access/help-guides';
import { HelpPreviewComponent } from '../../ui/help-preview/help-preview.component';

@Component({
  selector: 'app-help-center-page',
  imports: [
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericDataList,
    GenericCard,
    GenericEmptyState,
    GenericIcon,
    GenericSearchField,
    GenericSegmented,
    TPipe,
    HelpPreviewComponent,
  ],
  templateUrl: './help-center-page.component.html',
  styleUrl: './help-center-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpCenterPageComponent {
  private readonly permissions = inject(PermissionsService);
  private readonly i18n = inject(I18nPort);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly heading = viewChild<ElementRef<HTMLHeadingElement>>('heading');
  private previousArticle: string | null = null;

  readonly query = signal('');
  readonly category = signal<string | null>(null);
  readonly steps = [0, 1, 2] as const;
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
  readonly categories = computed(() => [...new Set(this.guides().map(guide => guide.category))]);
  readonly results = computed(() => {
    const query = normalizeHelpSearch(this.query());
    return this.guides().filter(guide => {
      const text = [
        'title',
        'goal',
        'tip',
        ...(guide.id === 'create-challenge' ? this.challengeGuideSteps : this.steps).flatMap(
          step => [`steps.${step}.title`, `steps.${step}.body`],
        ),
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
      return (
        (!this.category() || guide.category === this.category()) &&
        normalizeHelpSearch(text).includes(query)
      );
    });
  });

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

  clearFilters(): void {
    this.query.set('');
    this.category.set(null);
  }
}
