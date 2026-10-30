import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';

/**
 * Head of the market editor pages (offers, goals, auctions): a way back to the section they
 * hang from, the page title and a subtitle. Presentational; the container decides what to say
 * and where the back link goes (no back link when `backLink` is left out).
 */
@Component({
  selector: 'app-offer-editor-head',
  standalone: true,
  imports: [BackLinkComponent],
  template: `
    <div class="head-block">
      <header>
        @if (backLink(); as link) {
          <app-back-link [to]="link" [label]="backLabel()" />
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
