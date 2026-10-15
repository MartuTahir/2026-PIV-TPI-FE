import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { I18nPort } from '../../../../core/i18n';

/**
 * Head of the offer editor pages: a back link to the cohort's catalog, the page
 * title and a subtitle. Presentational; the container decides what to say.
 */
@Component({
  selector: 'app-offer-editor-head',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink],
  template: `
    <div class="head-block">
      @if (disabled()) {
        <!-- Not a link while a request is in flight: leaving now would cut it short. -->
        <span class="back" aria-disabled="true">
          <ng-container *ngTemplateOutlet="backContent" />
        </span>
      } @else {
        <a class="back" [routerLink]="['/marketplace/manage', courseId()]">
          <ng-container *ngTemplateOutlet="backContent" />
        </a>
      }
      <ng-template #backContent>
        <!-- ui-kit#103: no arrow-left icon -->
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m12 19-7-7 7-7" />
          <path d="M19 12H5" />
        </svg>
        {{ backLabel() }}
      </ng-template>
      <header>
        <h1>{{ title() }}</h1>
        <p class="subtitle">{{ subtitle() }}</p>
      </header>
    </div>
  `,
  styleUrl: './offer-editor-head.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferEditorHeadComponent {
  private readonly i18n = inject(I18nPort);

  readonly courseId = input.required<string>();
  /** Display name of the cohort, or null while it is unknown. */
  readonly cohortName = input<string | null>(null);
  readonly title = input.required<string>();
  readonly subtitle = input.required<string>();
  /** A request is in flight: the link stays as text so the page cannot be left mid-way. */
  readonly disabled = input(false);

  protected readonly backLabel = computed(() => {
    this.i18n.lang();
    return this.cohortName() ?? this.i18n.t('marketplace.manage.heading');
  });
}
