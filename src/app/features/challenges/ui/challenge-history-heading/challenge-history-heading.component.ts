import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericBackLink,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

@Component({
  selector: 'app-challenge-history-heading',
  imports: [GenericBreadcrumb, GenericBackLink, GenericTitle, TPipe],
  template: `
    <div class="breadcrumbs">
      <generic-back-link
        [href]="backHref()"
        [label]="'challengeHistory.back' | t"
        (click)="$event.preventDefault(); back.emit()"
      />
      <generic-breadcrumb
        [items]="breadcrumbs()"
        [navLabel]="'challengeHistory.breadcrumb' | t"
        (itemClick)="navigate($event)"
      />
    </div>
    <header>
      <generic-title [level]="1">{{ 'challengeHistory.title' | t }}</generic-title>
      @if (challengeTitle()) {
        <p>
          {{ challengeTitle() }}
          @if (version()) {
            · {{ version() }}
          }
          @if (challengeType()) {
            · {{ challengeType() }}
          }
        </p>
      }
    </header>
  `,
  styleUrl: './challenge-history-heading.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeHistoryHeadingComponent {
  private readonly i18n = inject(I18nPort);

  readonly challengeTitle = input('');
  readonly version = input('');
  readonly challengeType = input('');
  readonly backHref = input('/challenges');
  readonly catalog = output<void>();
  readonly back = output<void>();
  readonly breadcrumbs = computed<GenericBreadcrumbItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'catalog', label: this.i18n.t('challengeHistory.catalog') },
      ...(this.challengeTitle() ? [{ id: 'challenge', label: this.challengeTitle() }] : []),
      { id: 'history', label: this.i18n.t('challengeHistory.title') },
    ];
  });

  navigate(item: GenericBreadcrumbItem): void {
    if (item.id === 'catalog') this.catalog.emit();
    else if (item.id === 'challenge') this.back.emit();
  }
}
