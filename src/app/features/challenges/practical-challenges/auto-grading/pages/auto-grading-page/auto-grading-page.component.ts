import { ChangeDetectionStrategy, Component } from '@angular/core';

import { GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { LeaveConfirmable } from '../../../../data-access/unsaved-changes.guard';

/**
 * Empty container for the "Corrección automática" step of practical challenge authoring (HU-8.1-T7).
 *
 * Implements `LeaveConfirmable` so navigations away from the step can be confirmed once
 * the form and store are wired (HU-8.1-T8/T9). For now, it returns `true` (no unsaved work).
 */
@Component({
  selector: 'app-auto-grading-page',
  imports: [GenericTitle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auto-grading-page.component.html',
  styleUrl: './auto-grading-page.component.css',
})
export class AutoGradingPageComponent implements LeaveConfirmable {
  canLeave(_targetUrl?: string): boolean {
    return true;
  }
}
