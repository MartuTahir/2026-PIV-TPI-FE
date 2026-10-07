import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Title and lead line at the top of an auth stage card; the lead line is projected. */
@Component({
  selector: 'app-auth-card-head',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 [id]="titleId()">{{ title() }}</h1>
    <p><ng-content /></p>
  `,
  styles: `
    :host {
      display: block;
    }

    h1 {
      font-family: var(--font-display);
      font-size: var(--fs-h2-px);
      font-weight: 400;
      line-height: 1.5;
      letter-spacing: 0.02em;
      color: var(--text-primary);
      text-wrap: balance;
    }

    :host-context([data-appearance='sober']) h1 {
      font-size: var(--fs-h2);
      font-weight: 700;
      line-height: 1.2;
      letter-spacing: 0;
    }

    p {
      margin-top: 6px;
      color: var(--text-muted);
      font-size: var(--fs-ui);
      text-wrap: pretty;
    }

    p:empty {
      display: none;
    }
  `,
})
export class AuthCardHead {
  readonly title = input.required<string>();
  /** Id of the heading, so the step's form can reference it with `aria-labelledby`. */
  readonly titleId = input.required<string>();
}
