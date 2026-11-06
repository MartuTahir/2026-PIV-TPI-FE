import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericInput,
  GenericSearchField,
  GenericSelect,
  GenericSkeleton,
  GenericTabs,
  GenericTextarea,
  type GenericSelectOption,
  type GenericTabItem,
} from '@2026-p4-fe/ui';

import { AppNumberPipe } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { foldText } from '../../../../core/utils/fold-text';
import {
  AVAILABLE_COIN_ADJUSTMENT_MODES,
  COIN_ADJUSTMENT_MODES,
  COIN_ADJUSTMENT_REASONS,
  MAX_COIN_GRANT_REASON,
  coinGrantRecipients,
  parseCoinAmount,
  type CoinAdjustmentDraft,
  type CoinAdjustmentMode,
  type CoinAdjustmentReason,
  type CoinGrantFailure,
} from '../../data-access/coin-adjustment';
import type { StaffStudent } from '../../data-access/staff-economy';

/** A student the last grant left out, with the reason already as an i18n key. */
export interface SkippedStudent {
  id: string;
  name: string;
  reasonKey: string;
}

/**
 * Body of the "Ajuste de crédito" side panel: who, why and how much. Both tabs show the same
 * form; only crediting has a backend today, so the debit tab cannot be sent. The search filters
 * the list without touching the selection, and the panel emits a draft: the page confirms it and
 * sends it. The host creates it on open, so every adjustment starts from an empty form.
 */
@Component({
  selector: 'app-coin-adjustment-panel',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericInput,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericTabs,
    GenericTextarea,
    AppNumberPipe,
    TPipe,
  ],
  templateUrl: './coin-adjustment-panel.component.html',
  styleUrl: './coin-adjustment-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoinAdjustmentPanelComponent {
  private readonly i18n = inject(I18nPort);

  /** Students of the course: the list to pick from. */
  readonly students = input.required<readonly StaffStudent[]>();
  readonly rosterLoading = input(false);
  readonly rosterFailed = input(false);
  /** A grant is in flight: nothing can be sent or changed until it answers. */
  readonly busy = input(false);
  /** Why the last grant failed; null when it did not. */
  readonly failure = input<CoinGrantFailure | null>(null);
  /** Students the last grant left out; empty when it reached everybody. */
  readonly skipped = input<readonly SkippedStudent[]>([]);

  readonly mode = model<CoinAdjustmentMode>('credit');

  readonly submitted = output<CoinAdjustmentDraft>();
  readonly cancelled = output<void>();
  readonly retryRoster = output<void>();

  protected readonly maxReason = MAX_COIN_GRANT_REASON;

  // --- Tabs ---

  protected readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return COIN_ADJUSTMENT_MODES.map(id => ({
      id,
      label: this.i18n.t(`accounting.coinAdjustment.tabs.${id}`),
    }));
  });

  protected readonly modeAvailable = computed(() =>
    AVAILABLE_COIN_ADJUSTMENT_MODES.has(this.mode()),
  );

  // --- Students ---

  protected readonly search = signal('');
  private readonly selected = signal<ReadonlySet<string>>(new Set());
  /** "Select all" with no search and nobody unchecked after it: every active student. */
  private readonly allActive = signal(false);

  protected readonly visible = computed(() => {
    const needle = foldText(this.search());
    if (!needle) return this.students();
    return this.students().filter(
      student =>
        foldText(student.name ?? '').includes(needle) ||
        foldText(student.studentNumber ?? '').includes(needle),
    );
  });

  protected readonly selectedCount = computed(() => this.selected().size);

  protected readonly allVisibleSelected = computed(() => {
    const visible = this.visible();
    const selected = this.selected();
    return visible.length > 0 && visible.every(student => selected.has(student.userId));
  });

  protected readonly visibleSelectedCount = computed(() => {
    const selected = this.selected();
    return this.visible().filter(student => selected.has(student.userId)).length;
  });

  protected isSelected(id: string): boolean {
    return this.selected().has(id);
  }

  protected toggle(id: string, checked: boolean): void {
    const next = new Set(this.selected());
    if (checked) next.add(id);
    else next.delete(id);
    this.selected.set(next);
    this.allActive.set(false);
  }

  /** Checks or unchecks the students shown; the hidden ones keep their state. */
  protected toggleVisible(checked: boolean): void {
    const next = new Set(this.selected());
    for (const student of this.visible()) {
      if (checked) next.add(student.userId);
      else next.delete(student.userId);
    }
    this.selected.set(next);
    this.allActive.set(checked && !foldText(this.search()));
  }

  // --- Reason ---

  protected readonly reasonOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return COIN_ADJUSTMENT_REASONS.map(value => ({
      value,
      label: this.i18n.t(`accounting.coinAdjustment.reason.options.${value}`),
    }));
  });

  /** Fixed on "other" until Accounting has a catalog of reasons. */
  protected readonly reason = signal<CoinAdjustmentReason>('other');
  protected readonly description = signal('');

  // --- Amount ---

  protected readonly amountText = signal('');
  private readonly parsedAmount = computed(() => parseCoinAmount(this.amountText()));
  private readonly amount = computed(() => {
    const parsed = this.parsedAmount();
    return 'value' in parsed ? parsed.value : null;
  });

  // --- Validation ---

  /**
   * The send button stays disabled until the form is complete, and the footer says what is
   * missing: a field only complains about what was typed wrong, or what the backend pointed at.
   */
  private readonly serverFields = computed(() => {
    const failure = this.failure();
    return failure?.kind === 'validation' ? failure.fields : [];
  });

  protected readonly studentsError = computed(() =>
    this.serverFields().includes('students')
      ? this.i18n.t('accounting.coinAdjustment.students.required')
      : '',
  );

  protected readonly amountError = computed(() => {
    const parsed = this.parsedAmount();
    if ('problem' in parsed && parsed.problem !== 'required') {
      return this.i18n.t(`accounting.coinAdjustment.amount.errors.${parsed.problem}`);
    }
    return this.serverFields().includes('amount')
      ? this.i18n.t('accounting.coinAdjustment.amount.errors.server')
      : '';
  });

  protected readonly descriptionError = computed(() =>
    this.serverFields().includes('reason')
      ? this.i18n.t('accounting.coinAdjustment.reason.descriptionRequired')
      : '',
  );

  /** What is still missing to send, in the order of the form; empty when it is complete. */
  protected readonly missingKey = computed(() => {
    if (this.selectedCount() === 0) return 'accounting.coinAdjustment.missing.students';
    if (!this.description().trim()) return 'accounting.coinAdjustment.missing.description';
    if (this.amount() === null) return 'accounting.coinAdjustment.missing.amount';
    return '';
  });

  /** Monto × selected students. */
  protected readonly total = computed(() => {
    const amount = this.amount();
    return amount === null ? null : amount * this.selectedCount();
  });

  protected readonly isAllActive = this.allActive.asReadonly();

  protected readonly canSubmit = computed(
    () =>
      this.modeAvailable() &&
      !this.busy() &&
      this.selectedCount() > 0 &&
      this.amount() !== null &&
      !!this.description().trim(),
  );

  constructor() {
    // A student who left the list while the panel was open cannot be picked any longer.
    effect(() => {
      const ids = new Set(this.students().map(student => student.userId));
      const selected = this.selected();
      if ([...selected].some(id => !ids.has(id))) {
        this.selected.set(new Set([...selected].filter(id => ids.has(id))));
      }
    });
  }

  protected pickMode(id: string): void {
    const mode = COIN_ADJUSTMENT_MODES.find(candidate => candidate === id);
    if (mode) this.mode.set(mode);
  }

  protected pickReason(value: string): void {
    const reason = COIN_ADJUSTMENT_REASONS.find(candidate => candidate === value);
    if (reason) this.reason.set(reason);
  }

  protected submit(): void {
    const amount = this.amount();
    if (!this.canSubmit() || amount === null) return;
    this.submitted.emit({
      mode: this.mode(),
      recipients: coinGrantRecipients(this.selected(), this.allActive()),
      count: this.selectedCount(),
      amount,
      reason: this.description().trim(),
    });
  }
}
