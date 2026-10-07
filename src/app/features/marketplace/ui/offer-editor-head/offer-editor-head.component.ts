import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Head of the offer editor pages: a back link to the cohort's catalog, the page
 * title and a subtitle. Presentational; the container decides what to say.
 */
@Component({
  selector: 'app-offer-editor-head',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="head-block">
      <a class="back" [routerLink]="['/marketplace/manage', courseId()]">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m12 19-7-7 7-7" />
          <path d="M19 12H5" />
        </svg>
        {{ backLabel() }}
      </a>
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

    .back:hover {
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
  readonly courseId = input.required<string>();
  /** Display name of the cohort, or null while it is unknown. */
  readonly cohortName = input<string | null>(null);
  readonly title = input.required<string>();
  readonly subtitle = input.required<string>();

  protected readonly backLabel = computed(() => this.cohortName() ?? 'Catálogo');
}
