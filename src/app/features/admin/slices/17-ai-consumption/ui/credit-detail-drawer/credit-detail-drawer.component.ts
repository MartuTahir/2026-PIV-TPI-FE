import { formatDate } from '@angular/common';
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
  GenericButton,
  GenericDataItem,
  GenericDataList,
  GenericDataValue,
  GenericDrawer,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';

import {
  AdminCreditMovement,
  CreditAdministrativeOrigin,
  CreditPhysicalCall,
} from '../../data-access/admin-ai-credit.models';
import { adminCreditLabelKey, creditUsdText } from '../../data-access/admin-ai-credit-format';
import { domainLabel } from '../../data-access/ai-domain-labels';

/** What the drawer shows: one row of the history or one physical attempt. */
export type CreditDetail =
  { kind: 'movement'; item: AdminCreditMovement } | { kind: 'call'; item: CreditPhysicalCall };

const T = 'admin.aiConsumption.credits.detail';

/** How long the drawer says the request id was copied. */
export const COPIED_FEEDBACK_MS = 2000;

/**
 * Detail of one history row or one physical attempt, as label–value pairs. It shows only what the
 * answer carries: an empty value reads as "not recorded", never as zero, and the price is the
 * snapshot applied to the attempt, not the current one. The request id stays for support.
 */
@Component({
  selector: 'app-credit-detail-drawer',
  imports: [
    GenericButton,
    GenericDataList,
    GenericDataValue,
    GenericDrawer,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './credit-detail-drawer.component.html',
  styleUrl: './credit-detail-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreditDetailDrawerComponent {
  private readonly i18n = inject(I18nPort);

  /** Row or attempt on display; null closes the drawer. */
  readonly detail = input<CreditDetail | null>(null);

  /** The drawer was closed. */
  readonly closed = output<void>();
  /** The admin asked for the physical attempts of the attempt of a history row. */
  readonly attemptRequested = output<string>();

  protected readonly title = computed(() => {
    this.i18n.lang();
    const detail = this.detail();
    if (!detail) {
      return '';
    }
    return detail.kind === 'movement'
      ? this.i18n.t(adminCreditLabelKey('kinds', detail.item.kind))
      : domainLabel(detail.item.domain, this.i18n);
  });

  /** Whether the request id was just copied, while its confirmation is on screen. */
  readonly copied = signal(false);
  private copiedTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.copiedTimer));
  }

  /**
   * Copies the request id for support. "Copied" shows only once the clipboard took it.
   *
   * @param value request id of the row.
   * @returns when the copy ends.
   */
  copyRequestId(value: unknown): Promise<void> {
    if (typeof value !== 'string' || typeof navigator === 'undefined' || !navigator.clipboard) {
      return Promise.resolve();
    }
    return navigator.clipboard.writeText(value).then(
      () => {
        this.copied.set(true);
        clearTimeout(this.copiedTimer);
        this.copiedTimer = setTimeout(() => this.copied.set(false), COPIED_FEEDBACK_MS);
      },
      () => undefined,
    );
  }

  /** Attempt of a history row, to open its physical attempts. */
  protected readonly attemptId = computed(() => {
    const detail = this.detail();
    return detail?.kind === 'movement' ? detail.item.relatedAttemptId : null;
  });

  protected readonly items = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const detail = this.detail();
    if (!detail) {
      return [];
    }
    return detail.kind === 'movement'
      ? [...this.movementItems(detail.item), ...this.originItems(detail.item.origin)]
      : [...this.callItems(detail.item), ...this.originItems(detail.item.origin)];
  });

  protected readonly emptyText = computed(() => {
    this.i18n.lang();
    return this.i18n.t(`${T}.notRecorded`);
  });

  private movementItems(item: AdminCreditMovement): GenericDataItem[] {
    const rows: GenericDataItem[] = [
      { label: this.label('date'), value: this.date(item.occurredAt) },
      {
        label: this.label('quality'),
        value: this.i18n.t(adminCreditLabelKey('qualities', item.quality)),
      },
      { label: this.label('late'), value: this.yesNo(item.late) },
    ];
    if (item.postedDelta) {
      rows.push(
        { label: this.label('exactCredits'), value: item.postedDelta.exactCredits },
        { label: this.label('usd'), value: this.usd(item.postedDelta.usd) },
      );
    }
    if (item.reservation) {
      const reservation = item.reservation;
      rows.push(
        { label: this.label('original'), value: reservation.original.exactCredits },
        { label: this.label('currentHeld'), value: reservation.currentHeld.exactCredits },
        {
          label: this.label('released'),
          value: reservation.releasedAmount?.exactCredits ?? this.i18n.t(`${T}.releaseUnknown`),
        },
        { label: this.label('closedAt'), value: this.date(reservation.closedAt) },
        { label: this.label('coverage'), value: reservation.coverage, wide: true },
      );
    }
    return rows;
  }

  private callItems(item: CreditPhysicalCall): GenericDataItem[] {
    const price = item.appliedPrice;
    const link = item.financialLink;
    return [
      { label: this.label('date'), value: this.date(item.occurredAt) },
      { label: this.label('provider'), value: item.provider },
      { label: this.label('model'), value: item.model },
      { label: this.label('attemptSequence'), value: item.attemptSequence },
      { label: this.label('credentialScope'), value: item.credentialScope },
      { label: this.label('usageQuality'), value: item.usage.quality },
      { label: this.label('physicalCost'), value: this.usd(item.physicalCost.usd) },
      { label: this.label('costQuality'), value: item.physicalCost.quality },
      {
        label: this.label('inputPrice'),
        value: price ? this.usd(price.inputUsdPer1k) : this.i18n.t(`${T}.noPrice`),
      },
      { label: this.label('outputPrice'), value: price ? this.usd(price.outputUsdPer1k) : null },
      { label: this.label('priceSource'), value: price?.source },
      { label: this.label('priceFrom'), value: this.date(price?.effectiveFrom ?? null) },
      {
        label: this.label('link'),
        value: this.i18n.t(`admin.aiConsumption.credits.calls.link.${link.status}`),
        wide: true,
      },
      { label: this.label('settlementMode'), value: link.settlementMode },
      { label: this.label('settlementCount'), value: link.settlementCount },
      {
        label: this.label('studentCharge'),
        value: link.postedStudentCharge?.exactCredits,
      },
      { label: this.label('outcome'), value: item.outcome },
      { label: this.label('attemptState'), value: item.attemptState },
    ];
  }

  private originItems(origin: CreditAdministrativeOrigin): GenericDataItem[] {
    return [
      { label: this.label('source'), value: origin.source },
      { label: this.label('operation'), value: origin.relatedOperationId },
      { label: this.label('requestId'), value: origin.requestId, key: 'requestId', wide: true },
    ];
  }

  private label(key: string): string {
    return this.i18n.t(`${T}.${key}`);
  }

  private yesNo(value: boolean): string {
    return this.i18n.t(`${T}.${value ? 'yes' : 'no'}`);
  }

  private usd(value: string | null): string | null {
    return value === null ? null : creditUsdText(value, this.i18n.locale(), '');
  }

  private date(value: string | null): string | null {
    return value ? `${formatDate(value, 'medium', this.i18n.locale(), 'UTC')} UTC` : null;
  }
}
