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
  styles: `
    :host {
      display: block;
    }

    .head-block {
      /* The mock keeps the back link 10px above the heading. */
      display: grid;
      gap: 0.625rem;
    }

    .icon {
      flex: none;
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .back {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      justify-self: start;
      font-size: var(--fs-ui);
      font-weight: 600;
      text-decoration: none;
      color: var(--text-muted);
    }

    .back[aria-disabled='true'] {
      opacity: 0.55;
      cursor: default;
    }

    a.back:hover {
      color: var(--text-primary);
    }

    h1 {
      margin: 0;
      color: var(--text-primary);
      font-family: var(--font-retro);
      font-size: var(--fs-h1-px);
      line-height: 1.55;
      letter-spacing: 0.02em;
    }

    :host-context([data-appearance='sober']) h1 {
      font-size: var(--fs-h1);
      line-height: 1.15;
    }

    .subtitle {
      max-width: 64ch;
      margin: 0.375rem 0 0;
      color: var(--text-muted);
    }
  `,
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
