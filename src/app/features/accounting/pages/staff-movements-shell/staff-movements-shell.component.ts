import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { ManageMarketNavComponent } from '../../../marketplace/pages/manage-market-nav/manage-market-nav.component';

/**
 * "Movimientos" section of the professor market: its tabs, the Economía / Ranking selector on the
 * right and the screen picked. Each screen is a route, so a link can open either one.
 */
@Component({
  selector: 'app-staff-movements-shell',
  imports: [
    GenericButtonStyle,
    ManageMarketNavComponent,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TPipe,
  ],
  template: `
    <section class="page">
      <app-manage-market-nav [courseId]="courseId()" section="movements" />
      <nav class="screens" [attr.aria-label]="'accounting.staffEconomy.screensLabel' | t">
        <a
          class="screen"
          genericButton
          size="sm"
          routerLink="."
          routerLinkActive
          ariaCurrentWhenActive="page"
          #economy="routerLinkActive"
          [routerLinkActiveOptions]="{ exact: true }"
          [variant]="economy.isActive ? 'primary' : 'ghost'"
        >
          {{ 'accounting.staffEconomy.screens.economy' | t }}
        </a>
        <a
          class="screen"
          genericButton
          size="sm"
          routerLinkActive
          ariaCurrentWhenActive="page"
          #ranking="routerLinkActive"
          [routerLink]="['ranking', courseId()]"
          [variant]="ranking.isActive ? 'primary' : 'ghost'"
        >
          {{ 'accounting.staffEconomy.screens.ranking' | t }}
        </a>
      </nav>
      <router-outlet />
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .page {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-3);
    }

    .screen {
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-pill);
    }

    .screens {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StaffMovementsShellComponent {
  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();
}
