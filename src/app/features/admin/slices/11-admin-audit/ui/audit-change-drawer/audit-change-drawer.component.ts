import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericDataItem,
  GenericDataList,
  GenericDataValue,
  GenericDisclosure,
  GenericDrawer,
  GenericIcon,
  GenericIconButton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { AuditEntry } from '../../data-access/admin-audit.models';
import { auditReasonLabel } from '../../data-access/audit-diff.labels';
import { hasChange } from '../../data-access/audit-diff.view';
import { ADMIN_AUDIT_HELP_TOPICS } from '../../help-topics';
import { AuditDiffComponent } from '../audit-diff/audit-diff.component';

/** i18n prefix of the drawer texts. */
const DIFF_KEYS = 'admin.backoffice.audit.diff';

/** How long the copy button shows that the trace was copied. */
export const COPIED_FEEDBACK_MS = 2000;

/**
 * Side drawer with the detail of one audit entry: the full before/after comparison (S3-15) and
 * the trace, whole and copyable, for support. A drawer and not a modal
 * (`overlays-and-disclosure` §1, case 2): the ADMIN keeps the history in sight while reading one
 * change. `OverlayFocusDirective` moves the focus in, traps it, closes on `Esc` and returns it to
 * the row's button.
 */
@Component({
  selector: 'app-audit-change-drawer',
  standalone: true,
  imports: [
    GenericDataList,
    GenericDataValue,
    GenericDisclosure,
    GenericDrawer,
    GenericIcon,
    GenericIconButton,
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
        <!-- The trace is for support, not for the person reading the history: it stays folded. -->
        <generic-disclosure
          class="support"
          flush
          [title]="'admin.backoffice.audit.diff.support' | t"
        >
          <generic-data-list
            class="meta"
            [items]="meta()"
            [columns]="1"
            [emptyText]="'admin.backoffice.audit.diff.noTrace' | t"
          >
            <ng-template genericDataValue="trace" let-item>
              <span class="trace">
                <code class="trace-id">{{ item.value }}</code>
                <button
                  genericIconButton
                  type="button"
                  size="sm"
                  [attr.aria-label]="'admin.backoffice.audit.diff.copyTrace' | t"
                  (click)="copyTrace(item.value)"
                >
                  @if (copied() === item.value) {
                    <generic-icon name="check" [size]="16" />
                  } @else {
                    <!-- ui-review: UI-056; TODO(ui-kit): the kit has no copy icon yet. -->
                    <svg
                      class="tpi-icon"
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      aria-hidden="true"
                    >
                      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                    </svg>
                  }
                </button>
              </span>
            </ng-template>
          </generic-data-list>
        </generic-disclosure>
        <p class="tpi-sr-only" aria-live="polite">
          @if (copied() !== null) {
            {{ 'admin.backoffice.audit.diff.traceCopied' | t }}
          }
        </p>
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

  /** Trace copied last, while its confirmation is on screen. */
  readonly copied = signal<string | null>(null);
  private copiedTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.copiedTimer));
  }

  readonly showsChange = computed(() => {
    const entry = this.entry();
    return entry !== null && hasChange(entry);
  });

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

  /**
   * The trace as the backend recorded it (a W3C traceparent or a request id), whole. Only a
   * recorded trace takes the copy template: the list renders a keyed item by its template even
   * when it is empty, and an empty one must read "Sin traza registrada".
   */
  readonly meta = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const trace = this.entry()?.correlationId?.trim() ?? '';
    return [
      {
        key: trace !== '' ? 'trace' : undefined,
        label: this.i18n.t(`${DIFF_KEYS}.trace`),
        value: trace,
      },
    ];
  });

  /** Announces "copied" only once the clipboard took the trace; a refused write says nothing. */
  copyTrace(trace: unknown): Promise<void> {
    if (typeof trace !== 'string' || typeof navigator === 'undefined' || !navigator.clipboard) {
      return Promise.resolve();
    }
    return navigator.clipboard.writeText(trace).then(
      () => {
        this.copied.set(trace);
        clearTimeout(this.copiedTimer);
        this.copiedTimer = setTimeout(() => this.copied.set(null), COPIED_FEEDBACK_MS);
      },
      () => undefined,
    );
  }
}
