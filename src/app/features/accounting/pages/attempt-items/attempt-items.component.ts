import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericConfirmModal,
  GenericDisclosure,
  GenericIcon,
  GenericIconButton,
  GenericItemIcon,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { AccountingApiService } from '../../data-access/accounting-http/accounting-api.service';
import {
  type AttemptEntry,
  type AttemptItem,
  type AttemptItemOutcome,
  consumedBy,
  hideAttemptItems,
  isAttemptItemsHidden,
  outcomeOf,
  readAttemptItems,
  reservedFor,
  saveAttemptItems,
  stateOf,
} from '../../data-access/attempt-items';
import { ACCOUNTING_HELP_TOPICS } from '../../help-topics';

/** An item of the attempt with what became of it, once there is a result. */
interface AttemptItemRow extends AttemptItem {
  outcome: AttemptItemOutcome;
}

/** Badge of each outcome: the label says it, the tone only repeats it. */
const OUTCOME_TONE: Record<AttemptItemOutcome, 'primary' | 'gold' | 'success' | 'neutral'> = {
  reserved: 'primary',
  notTaken: 'neutral',
  consumed: 'gold',
  returned: 'success',
  pending: 'neutral',
};

/**
 * Which equipped items an attempt entered with, and, once it has a result, which of them the
 * result spent. The items come from the entry question of the roadmap, checked against what the
 * Motor reserved, or from Accounting when it says which challenge reserved them. They are kept for
 * the tab, because a settled attempt moves them out of RESERVED.
 *
 * Closed by default while the attempt runs and open once there is a result; the student can hide
 * it for the attempt after a confirmation. It renders nothing when the attempt entered without
 * items or without the course, which travels with an attempt opened from the roadmap.
 */
@Component({
  selector: 'app-attempt-items',
  imports: [
    GenericBadge,
    GenericButton,
    GenericConfirmModal,
    GenericDisclosure,
    GenericIcon,
    GenericIconButton,
    GenericItemIcon,
    HelpHintComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (rows(); as rows) {
      <generic-disclosure
        class="attempt-items"
        data-testid="attempt-items"
        [title]="title() | t"
        [summary]="summary()"
        [count]="rows.length"
        [(open)]="expanded"
      >
        <span disclosureActions class="actions">
          <app-help-hint [topic]="help" placement="left" />
          <button
            genericIconButton
            size="sm"
            type="button"
            [attr.aria-label]="'attemptItems.hide' | t"
            (click)="confirmingHide.set(true)"
          >
            <generic-icon name="close" [size]="16" />
          </button>
        </span>
        <ul class="items">
          @for (row of rows; track row.id) {
            <li class="item">
              @if (row.art; as art) {
                <generic-item-icon [kind]="art.kind" [tier]="art.tier" [size]="24" />
              }
              <span>{{ row.name }}</span>
              <generic-badge size="sm" [tone]="toneOf(row.outcome)">
                {{ 'attemptItems.outcome.' + row.outcome | t }}
              </generic-badge>
            </li>
          }
        </ul>
        @if (settled() ? pending() : notTaken()) {
          <p class="note">
            {{ (settled() ? 'attemptItems.pendingNote' : 'attemptItems.notTakenNote') | t }}
          </p>
          <generic-button
            variant="link"
            size="sm"
            [disabled]="items.isLoading()"
            (click)="items.reload()"
          >
            {{ 'attemptItems.refresh' | t }}
          </generic-button>
        }
        @if (!settled()) {
          <p class="note">{{ 'attemptItems.spentNote' | t }}</p>
        }
      </generic-disclosure>
      <generic-confirm-modal
        [(open)]="confirmingHide"
        [title]="'attemptItems.hideConfirm.title' | t"
        [message]="'attemptItems.hideConfirm.message' | t"
        [confirmLabel]="'attemptItems.hideConfirm.confirm' | t"
        [cancelLabel]="'attemptItems.hideConfirm.cancel' | t"
        (confirmed)="hide()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
    }

    /* Nothing to show: the host takes no room, nor a gap, in the page's layout. */
    :host(:empty) {
      display: none;
    }

    .actions {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }

    .items {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .item {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      color: var(--tpi-text);
    }

    .note {
      margin: var(--space-2) 0 0;
      color: var(--tpi-text-secondary);
    }
  `,
})
export class AttemptItemsComponent {
  /** Cohort id of the course; without it nothing is shown. */
  readonly courseId = input<string | null>(null);
  /** Challenge of the attempt. */
  readonly challengeId = input<string | null>(null);
  readonly attemptId = input.required<string>();
  /** True once the attempt has its result: the items are then read again to tell what was spent. */
  readonly settled = input(false);

  private readonly accounting = inject(AccountingApiService);

  protected readonly items = this.accounting.myItemsResource(() =>
    this.hidden() ? undefined : (this.course() ?? undefined),
  );
  protected readonly help = ACCOUNTING_HELP_TOPICS.itemUse;

  /** Items the attempt entered with, as this tab saw them. */
  private readonly entered = linkedSignal<string, AttemptEntry | null>({
    source: this.attemptId,
    computation: attemptId => readAttemptItems(attemptId),
  });
  /** Course and challenge of the attempt: from the page, or as the roadmap kept them on entry. */
  private readonly course = computed(() => this.courseId() ?? this.entered()?.courseId ?? null);
  private readonly challenge = computed(
    () => this.challengeId() ?? this.entered()?.challengeId ?? null,
  );
  /** The student closed the box for this attempt. */
  private readonly hidden = linkedSignal<string, boolean>({
    source: this.attemptId,
    computation: attemptId => isAttemptItemsHidden(attemptId),
  });
  /** Closed while the attempt runs, so it does not take room from the questions; open with a result. */
  protected readonly expanded = linkedSignal(() => this.settled());
  protected readonly confirmingHide = signal(false);

  constructor() {
    // Without the entry of the roadmap, Accounting can still name what it reserved for the
    // challenge: it is kept, so the result can tell what became of it.
    effect(() => {
      const inventory = this.items.hasValue() ? this.items.value() : undefined;
      const challengeId = this.challenge();
      if (!inventory || !challengeId || this.settled()) return;
      untracked(() => {
        if (this.entered()) return;
        const reserved = reservedFor(inventory.items ?? [], challengeId);
        if (reserved.length === 0) return;
        const entry: AttemptEntry = {
          items: reserved,
          courseId: this.course() ?? undefined,
          challengeId,
        };
        this.entered.set(entry);
        saveAttemptItems(this.attemptId(), entry);
      });
    });
    // The result arrives while the page is open: read again to see what it spent.
    let wasSettled = this.settled();
    effect(() => {
      const settled = this.settled();
      if (settled && !wasSettled) untracked(() => this.items.reload());
      wasSettled = settled;
    });
  }

  /** The rows to show, or null while there is nothing to tell (or the attempt used no items). */
  protected readonly rows = computed<AttemptItemRow[] | null>(() => {
    const challengeId = this.challenge();
    if (this.hidden() || !this.course() || !challengeId || !this.items.hasValue()) return null;
    const inventory = this.items.value()?.items ?? [];
    const settled = this.settled();
    let entered = this.entered()?.items ?? null;
    if (entered === null && settled) {
      // Opened after the result: only Accounting's record can tell what was spent.
      entered = consumedBy(inventory, challengeId);
    }
    if (!entered?.length) return null;
    return entered.map(item => ({
      ...item,
      outcome: settled ? outcomeOf(item, inventory, challengeId) : stateOf(item, inventory),
    }));
  });

  protected readonly notTaken = computed(
    () => this.rows()?.some(row => row.outcome === 'notTaken') ?? false,
  );

  protected readonly pending = computed(
    () => this.rows()?.some(row => row.outcome === 'pending') ?? false,
  );

  protected readonly title = computed(() =>
    this.settled() ? 'attemptItems.settledTitle' : 'attemptItems.enteredTitle',
  );

  /** The names, shown while the box is closed. */
  protected readonly summary = computed(
    () =>
      this.rows()
        ?.map(row => row.name)
        .join(', ') ?? '',
  );

  protected toneOf(outcome: AttemptItemOutcome): 'primary' | 'gold' | 'success' | 'neutral' {
    return OUTCOME_TONE[outcome];
  }

  /** Hides the box for the rest of the attempt, once the student confirmed it. */
  protected hide(): void {
    this.confirmingHide.set(false);
    this.hidden.set(true);
    hideAttemptItems(this.attemptId());
  }
}
