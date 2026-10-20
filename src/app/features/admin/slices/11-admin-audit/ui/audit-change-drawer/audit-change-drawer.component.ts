import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericDrawer } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../../core/i18n';
import { AuditEntry } from '../../data-access/admin-audit.models';
import { hasChange } from '../../data-access/audit-diff.view';
import { AuditDiffComponent } from '../audit-diff/audit-diff.component';

/**
 * Side drawer with the full before/after comparison of one audit entry (S3-15). A drawer and not
 * a modal (`overlays-and-disclosure` §1, case 2): the ADMIN keeps the history in sight while
 * reading one change. `OverlayFocusDirective` moves the focus in, traps it, closes on `Esc` and
 * returns it to the "Ver cambio" button.
 */
@Component({
  selector: 'app-audit-change-drawer',
  standalone: true,
  imports: [GenericDrawer, OverlayFocusDirective, TPipe, AuditDiffComponent],
  template: `
    <generic-drawer
      [open]="entry() !== null"
      side="right"
      size="md"
      [title]="title()"
      [subtitle]="subtitle()"
      [closeLabel]="'admin.backoffice.audit.diff.close' | t"
      (closed)="closed.emit()"
    >
      @if (entry(); as current) {
        @if (showsChange()) {
          <app-audit-diff
            [oldValue]="current.oldValue"
            [newValue]="current.newValue"
            [subject]="title()"
          />
        } @else {
          <p class="no-detail">{{ 'admin.backoffice.audit.diff.noDetail' | t }}</p>
        }
        @if (reason(); as text) {
          <p class="reason">
            <span class="reason-label">{{ 'admin.backoffice.audit.diff.reason' | t }}</span>
            {{ text }}
          </p>
        }
      }
    </generic-drawer>
  `,
  styles: `
    .reason {
      margin-top: var(--space-3);
    }
    .reason-label {
      font-weight: 600;
      margin-right: var(--space-1);
    }
    .no-detail {
      color: var(--tpi-text-secondary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditChangeDrawerComponent {
  /** Entry whose change is shown; null keeps the drawer closed. */
  readonly entry = input<AuditEntry | null>(null);
  /** Readable name of what changed (its current name, never a UUID). */
  readonly title = input('');
  /** Event and moment of the change, already in the active language and format. */
  readonly subtitle = input('');

  /** Emitted when the ADMIN closes the drawer (button, `Esc` or backdrop). */
  readonly closed = output<void>();

  readonly showsChange = computed(() => {
    const entry = this.entry();
    return entry !== null && hasChange(entry);
  });

  /** Reason the ADMIN typed for the change, when the backend recorded one. */
  readonly reason = computed(() => {
    const reason = this.entry()?.payload?.['reason'];
    return typeof reason === 'string' && reason.trim() !== '' ? reason.trim() : null;
  });
}
