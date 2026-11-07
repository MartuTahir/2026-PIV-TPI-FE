import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericDataList,
  GenericDrawer,
  GenericTitle,
  type GenericDataItem,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import type { CoinGrantEntryDto } from '../../data-access/coin-grants-audit.models';

/** i18n prefix of the texts of the tab. */
const KEYS = 'admin.backoffice.audit.coinGrants';

/** Roles Accounting names as who made an adjustment; another one is left out. */
const ROLES: ReadonlySet<string> = new Set(['PROFESSOR', 'ADMIN']);

/**
 * Side drawer with the detail of one manual adjustment: why it was made (the concept, or the text
 * written with "Otro motivo"), who made it and for whom, and whether it is still in force. "Anular"
 * would write a compensating entry and mark this one voided, never delete it; Accounting has no way
 * to do it yet (see the backend issue), so the button shows turned off and says so.
 */
@Component({
  selector: 'app-coin-grants-audit-drawer',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericDataList,
    GenericDrawer,
    GenericTitle,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="entry() !== null"
      side="right"
      size="lg"
      [title]="title()"
      [subtitle]="subtitle()"
      [closeLabel]="'admin.backoffice.audit.coinGrants.detail.close' | t"
      (closed)="closed.emit()"
    >
      @if (entry(); as current) {
        <section class="reason-block" aria-labelledby="coin-grant-reason-heading">
          <div class="section-heading">
            <generic-title id="coin-grant-reason-heading" [level]="3">
              {{ 'admin.backoffice.audit.coinGrants.detail.reason' | t }}
            </generic-title>
          </div>
          <generic-card padding="sm" outlineColor="primary">
            <p class="summary">{{ reason() }}</p>
          </generic-card>
        </section>

        <section class="event-context" aria-labelledby="coin-grant-data-heading">
          <div class="section-heading">
            <generic-title id="coin-grant-data-heading" [level]="3">
              {{ 'admin.backoffice.audit.detail.eventInformation' | t }}
            </generic-title>
          </div>
          <generic-card padding="sm">
            <generic-data-list class="context" [items]="context()" [columns]="2" />
          </generic-card>
        </section>

        <section class="void-block" aria-labelledby="coin-grant-void-heading">
          <div class="section-heading">
            <generic-title id="coin-grant-void-heading" [level]="3">
              {{ 'admin.backoffice.audit.coinGrants.detail.statusTitle' | t }}
            </generic-title>
            @if (current.voided) {
              <generic-badge tone="neutral" appearance="outline" size="sm">
                {{ 'admin.backoffice.audit.coinGrants.status.voided' | t }}
              </generic-badge>
            } @else {
              <generic-badge tone="success" size="sm">
                {{ 'admin.backoffice.audit.coinGrants.status.active' | t }}
              </generic-badge>
            }
          </div>
          @if (current.voided) {
            <p class="note">{{ voidedNote() }}</p>
          } @else {
            <generic-callout tone="info" density="compact">
              <p>{{ 'admin.backoffice.audit.coinGrants.detail.voidUnavailable' | t }}</p>
            </generic-callout>
            <div class="actions">
              <!-- Turned off until Accounting can void an adjustment (backend issue). -->
              <generic-button variant="danger" [disabled]="true">
                {{ 'admin.backoffice.audit.coinGrants.detail.void' | t }}
              </generic-button>
            </div>
          }
        </section>
      }
    </generic-drawer>
  `,
  styleUrls: ['../audit-detail.css', './coin-grants-audit-drawer.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoinGrantsAuditDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  /** The entry whose detail is open; null while the drawer is closed. */
  readonly entry = input<CoinGrantEntryDto | null>(null);
  /** Names of the people the entry mentions, by account id. */
  readonly names = input<ReadonlyMap<string, string>>(new Map());
  /** Name of the course of the entry, when it is known. */
  readonly courseName = input<string | null>(null);

  readonly closed = output<void>();

  protected readonly title = computed(() => {
    const entry = this.entry();
    return entry ? this.person(entry.studentId) : '';
  });

  protected readonly subtitle = computed(() => {
    const entry = this.entry();
    if (!entry) return '';
    this.i18n.lang();
    return this.i18n.t(`${KEYS}.operation.${entry.operation === 'DEBIT' ? 'debit' : 'credit'}`);
  });

  /** What the student read: the text of "Otro motivo", or the label of the concept. */
  protected readonly reason = computed(() => {
    const entry = this.entry();
    if (!entry) return '';
    // An empty text is no reason: the label of the concept reads instead.
    const written = entry.reason?.trim();
    if (written) return written;
    return entry.conceptLabel ?? this.i18n.t(`${KEYS}.detail.noReason`);
  });

  protected readonly context = computed<GenericDataItem[]>(() => {
    const entry = this.entry();
    if (!entry) return [];
    this.i18n.lang();
    const label = (key: string): string => this.i18n.t(`${KEYS}.detail.fields.${key}`);
    const role =
      entry.requestedByRole && ROLES.has(entry.requestedByRole)
        ? this.i18n.t(`${KEYS}.roles.${entry.requestedByRole}`)
        : null;
    return [
      { label: label('when'), value: this.format.dateTime(entry.createdDatetime) },
      {
        label: label('responsible'),
        value: role
          ? `${this.person(entry.requestedBy)} (${role})`
          : this.person(entry.requestedBy),
      },
      { label: label('student'), value: this.person(entry.studentId) },
      { label: label('course'), value: this.courseName() ?? this.i18n.t(`${KEYS}.people.unnamed`) },
      { label: label('concept'), value: entry.conceptLabel ?? entry.concept },
      { label: label('amount'), value: this.signedAmount(entry.amount) },
    ];
  });

  protected readonly voidedNote = computed(() => {
    const entry = this.entry();
    if (!entry?.voided) return '';
    this.i18n.lang();
    return this.i18n.t(`${KEYS}.detail.voidedOn`, {
      when: entry.voidedDatetime ? this.format.dateTime(entry.voidedDatetime) : '—',
      who: entry.voidedBy ? this.person(entry.voidedBy) : '—',
    });
  });

  private person(id: string): string {
    return this.names().get(id) ?? this.i18n.t(`${KEYS}.people.unnamed`);
  }

  private signedAmount(amount: number): string {
    const value = this.format.number(Math.abs(amount), '1.0-2');
    return amount < 0 ? `−${value}` : `+${value}`;
  }
}
