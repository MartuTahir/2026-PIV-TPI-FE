import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Params, RouterLink, UrlTree } from '@angular/router';

import { GenericIcon } from '@2026-p4-fe/ui';

/**
 * The one back link of the app, drawn by `<app-page>` above the title: a chevron and the name of the
 * destination in the font of the active appearance, muted text that brightens on a quiet button fill
 * on hover. The visible text is the destination ("Funcionalidades"); the accessible name says the
 * action ("Volver a Funcionalidades") and contains the visible text (WCAG 2.5.3). See
 * `docs/design/navigation.md`.
 *
 * It exists because `GenericBackLink` of the kit takes no `queryParams` (ui-kit issue pending), so a
 * link that keeps a tab or filters could not use it. Once the kit accepts them this becomes a thin
 * wrapper of it, or is replaced.
 */
@Component({
  selector: 'app-back-link',
  imports: [GenericIcon, RouterLink],
  template: `
    <a
      class="back"
      [routerLink]="to()"
      [queryParams]="queryParams()"
      [attr.aria-label]="ariaLabel() || null"
    >
      <generic-icon class="chevron" name="chevron" [size]="12" />
      {{ label() }}
    </a>
  `,
  styles: `
    :host {
      display: block;
      /* In a grid the link keeps its own width and sits at the start, not centered. */
      justify-self: start;
    }

    .back {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      min-height: 1.5rem;
      padding: var(--space-1) var(--space-2);
      /* Pulled back by its padding so the chevron lines up with the title; the fill hangs outside. */
      margin-inline-start: calc(-1 * var(--space-2));
      font-family: var(--font-ui);
      font-size: var(--fs-small);
      font-weight: 600;
      color: var(--text-muted);
      text-decoration: none;
      border-radius: var(--radius-control);
    }

    /* On hover it reads as a quiet button (the kit quiet hover fill), not as a blue link. */
    .back:hover {
      color: var(--text-primary);
      background: var(--bg-surface-alt);
    }

    .back:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }

    /* The kit chevron points right. */
    .chevron {
      transform: scaleX(-1);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackLinkComponent {
  /** Where it goes: a path, router commands or a ready `UrlTree` (which can carry its own query). */
  readonly to = input.required<string | readonly unknown[] | UrlTree>();
  /** Visible text, already translated: the name of the destination. */
  readonly label = input.required<string>();
  /** Accessible name when it says more than `label` ("Volver a Funcionalidades"); must contain it. */
  readonly ariaLabel = input<string>();
  /** Query to keep on the way back (a tab, filters). Leave out when `to` is a `UrlTree`. */
  readonly queryParams = input<Params | null>(null);
}
