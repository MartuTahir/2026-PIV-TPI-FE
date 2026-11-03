import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';

import { filter, map } from 'rxjs';

import { GenericSegmented, type GenericSegmentedOption } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ManageMarketNavComponent } from '../../../marketplace/pages/manage-market-nav/manage-market-nav.component';

const RANKING = 'ranking';
const ECONOMY = 'economy';

/**
 * "Movimientos" section of the professor market: its tabs, the Economía / Ranking selector on the
 * right and the screen picked. Each screen is a route, so a link can open either one.
 */
@Component({
  selector: 'app-staff-movements-shell',
  imports: [GenericSegmented, ManageMarketNavComponent, RouterOutlet, TPipe],
  templateUrl: './staff-movements-shell.component.html',
  styleUrl: './staff-movements-shell.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StaffMovementsShellComponent {
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();

  private readonly url = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly screen = computed(() =>
    this.url().includes(`/movements/${RANKING}`) ? RANKING : ECONOMY,
  );

  protected readonly options = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [ECONOMY, RANKING].map(value => ({
      value,
      label: this.i18n.t(`accounting.staffEconomy.screens.${value}`),
    }));
  });

  protected pick(screen: string): void {
    const target = screen === RANKING ? [RANKING, this.courseId()] : ['./'];
    void this.router.navigate(target, { relativeTo: this.route });
  }
}
