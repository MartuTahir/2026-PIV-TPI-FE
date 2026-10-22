import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Head of the offer editor pages: the page title and a subtitle. The way back to the catalog is
 * the breadcrumb of the top bar. Presentational; the container decides what to say.
 */
@Component({
  selector: 'app-offer-editor-head',
  standalone: true,
  template: `
    <div class="head-block">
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
  readonly title = input.required<string>();
  readonly subtitle = input.required<string>();
}
