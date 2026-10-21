import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Params, RouterLink, UrlTree } from '@angular/router';

import { GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

/**
 * The one back link of the app: a quiet button with the kit arrow, at the start of the page above
 * the title. Use it only where the breadcrumb of the top bar cannot do the job (a tab or filters to
 * return to, or where the user came from); see `docs/design/navigation.md`.
 *
 * It exists because `GenericBackLink` of the kit takes no `queryParams` (ui-kit issue pending), so a
 * link that keeps a tab or filters could not use it, and every screen drew its own. Once the kit
 * accepts them this becomes a thin wrapper of it, or is replaced.
 */
@Component({
  selector: 'app-back-link',
  imports: [GenericButtonStyle, GenericIcon, RouterLink],
  template: `
    <a genericButton variant="quiet" size="sm" [routerLink]="to()" [queryParams]="queryParams()">
      <generic-icon name="arrow-left" [size]="16" />
      {{ label() }}
    </a>
  `,
  styles: `
    :host {
      display: block;
      /* In a grid the link keeps its own width and sits at the start, not centered. */
      justify-self: start;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackLinkComponent {
  /** Where it goes: a path, router commands or a ready `UrlTree` (which can carry its own query). */
  readonly to = input.required<string | readonly unknown[] | UrlTree>();
  /** Visible and accessible text, already translated. */
  readonly label = input.required<string>();
  /** Query to keep on the way back (a tab, filters). Leave out when `to` is a `UrlTree`. */
  readonly queryParams = input<Params | null>(null);
}
