import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericDrawer, GenericTitle } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { AuditEntry } from '../../data-access/admin-audit.models';
import { auditReasonLabel } from '../../data-access/audit-diff.labels';
import { hasChange } from '../../data-access/audit-diff.view';
import { ADMIN_AUDIT_HELP_TOPICS } from '../../help-topics';
import { AuditDiffComponent } from '../audit-diff/audit-diff.component';

/**
 * Side drawer with the detail of one audit entry: the full before/after comparison (S3-15) and
 * the reason. A drawer and not a modal (`overlays-and-disclosure` §1, case 2): the ADMIN keeps the
 * history in sight while reading one change. The trace id is an implementation detail and is not
 * shown. `OverlayFocusDirective` moves the focus in, traps it, closes on `Esc` and returns it to
 * the row's button.
 */
@Component({
  selector: 'app-audit-change-drawer',
  standalone: true,
  imports: [
    GenericDrawer,
    GenericTitle,
    HelpHintComponent,
    OverlayFocusDirective,
    TPipe,
    AuditDiffComponent,
  ],
  template: `
    <generic-drawer
      [open]="entry() !== null"
      side="right"
      size="md"
      [title]="heading()"
      [subtitle]="subtitle()"
      [closeLabel]="'admin.backoffice.audit.diff.close' | t"
      (closed)="closed.emit()"
    >
      @if (entry(); as current) {
        @if (namedByCurrentName()) {
          <!-- The backend sends the name of today, which may differ from the one it had then. -->
          <p class="name-note">{{ 'admin.backoffice.audit.diff.currentNameNote' | t }}</p>
        }
        @if (showsChange()) {
          <!-- The kit draws the drawer title, so the help sits beside this heading instead. -->
          <!-- TODO(ui-kit): GenericPopover leaves the focus on the "i" when it is the first overlay
               of the page; with the keyboard (Tab to the "i", Enter) the focus does go in. -->
          <div class="title-row">
            <generic-title [level]="3">
              {{ 'admin.backoffice.audit.diff.heading' | t }}
            </generic-title>
            <app-help-hint [topic]="help.beforeAfter" />
          </div>
          <app-audit-diff
            [oldValue]="current.oldValue"
            [newValue]="current.newValue"
            [subject]="heading()"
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
  styleUrl: './audit-change-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditChangeDrawerComponent {
  private readonly i18n = inject(I18nPort);

  protected readonly help = ADMIN_AUDIT_HELP_TOPICS;

  /** Entry whose detail is shown; null keeps the drawer closed. */
  readonly entry = input<AuditEntry | null>(null);
  /** Readable name of what changed (its current name, never a UUID). */
  readonly heading = input('');
  /** Event and moment of the change, already in the active language and format. */
  readonly subtitle = input('');

  /** Emitted when the ADMIN closes the drawer (button, `Esc` or backdrop). */
  readonly closed = output<void>();

  readonly showsChange = computed(() => {
    const entry = this.entry();
    return entry !== null && hasChange(entry);
  });

  /** Whether the drawer is titled by the entity's current name, which may not be the one it had. */
  readonly namedByCurrentName = computed(() => (this.entry()?.summaryLabel?.trim() ?? '') !== '');

  /**
   * Reason of the change, when the backend recorded one. The ones the backend writes itself come
   * translated; a reason an ADMIN typed is shown as typed.
   */
  readonly reason = computed(() => {
    this.i18n.lang();
    const reason = this.entry()?.payload?.['reason'];
    return typeof reason === 'string' && reason.trim() !== ''
      ? auditReasonLabel(this.i18n, reason.trim())
      : null;
  });
}
