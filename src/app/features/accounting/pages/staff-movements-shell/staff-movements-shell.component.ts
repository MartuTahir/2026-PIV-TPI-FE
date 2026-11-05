import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { ManageMarketNavComponent } from '../../../marketplace/pages/manage-market-nav/manage-market-nav.component';

/**
 * "Movimientos" section of the professor market: its tabs and the economy of the course. The
 * ranking has its own section in the menu, so this one no longer offers it.
 */
@Component({
  selector: 'app-staff-movements-shell',
  imports: [ManageMarketNavComponent, RouterOutlet],
  templateUrl: './staff-movements-shell.component.html',
  styleUrl: './staff-movements-shell.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StaffMovementsShellComponent {
  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();
}
