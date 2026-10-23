import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericBackLink } from '@2026-p4-fe/ui';

/**
 * Head of the market editor pages (offers, goals, auctions): a way back to the section they
 * hang from, the page title and a subtitle. Presentational; the container decides what to say
 * and where the back link goes (no back link when `backLink` is left out).
 */
@Component({
  selector: 'app-offer-editor-head',
  standalone: true,
  imports: [GenericBackLink],
  template: `
    <div class="head-block">
      <header>
        @if (backLink(); as link) {
          <generic-back-link [link]="link" [label]="backLabel()" />
        }
        <h1>{{ title() }}</h1>
        <p class="subtitle">{{ subtitle() }}</p>
      </header>
    </div>
  `,
  styleUrl: './offer-editor-head.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferEditorHeadComponent {
  readonly title = input.required<string>();
  readonly subtitle = input.required<string>();
  /** Route of the section this editor hangs from. */
  readonly backLink = input<readonly unknown[] | undefined>(undefined);
  /** Names the destination of the back link ("Volver a Tienda"). */
  readonly backLabel = input('');
}
