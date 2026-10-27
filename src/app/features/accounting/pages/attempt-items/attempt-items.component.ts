import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  untracked,
} from '@angular/core';

import { GenericBadge, GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AccountingApiService } from '../../data-access/accounting-http/accounting-api.service';
import {
  type AttemptItem,
  type AttemptItemOutcome,
  consumedBy,
  outcomeOf,
  readAttemptItems,
  reservedFor,
  saveAttemptItems,
} from '../../data-access/attempt-items';

/** An item of the attempt with what became of it, once there is a result. */
interface AttemptItemRow extends AttemptItem {
  outcome: AttemptItemOutcome | null;
}

/** Badge of each outcome: the label says it, the tone only repeats it. */
const OUTCOME_TONE: Record<AttemptItemOutcome, 'gold' | 'success' | 'neutral'> = {
  consumed: 'gold',
  returned: 'success',
  pending: 'neutral',
};

/**
 * Which equipped items an attempt entered with, and, once it has a result, which of them the
 * result spent. The items the Motor reserved are read from Accounting when the attempt opens and
 * kept for the tab, because a settled attempt moves them out of RESERVED.
 *
 * It renders nothing without the course, which travels with an attempt opened from the roadmap.
 */
@Component({
  selector: 'app-attempt-items',
  imports: [GenericBadge, GenericButton, GenericCallout, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (rows(); as rows) {
      <generic-callout
        class="attempt-items"
        tone="info"
        density="compact"
        [title]="title() | t"
        data-testid="attempt-items"
      >
        @if (rows.length > 0) {
          <ul class="items">
            @for (row of rows; track row.id) {
              <li class="item">
                <span>{{ row.name }}</span>
                @if (row.outcome; as outcome) {
                  <generic-badge size="sm" [tone]="toneOf(outcome)">
                    {{ 'attemptItems.outcome.' + outcome | t }}
                  </generic-badge>
                }
              </li>
            }
          </ul>
          @if (settled()) {
            @if (pending()) {
              <p class="note">{{ 'attemptItems.pendingNote' | t }}</p>
              <generic-button
                variant="link"
                size="sm"
                [disabled]="items.isLoading()"
                (click)="items.reload()"
              >
                {{ 'attemptItems.refresh' | t }}
              </generic-button>
            }
          } @else {
            <p class="note">{{ 'attemptItems.spentNote' | t }}</p>
          }
        }
      </generic-callout>
    }
  `,
  styles: `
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

  protected readonly items = this.accounting.myItemsResource(() => this.courseId() ?? undefined);

  /** Items the attempt entered with, as this tab saw them on entry. */
  private readonly entered = linkedSignal<string, AttemptItem[] | null>({
    source: this.attemptId,
    computation: attemptId => readAttemptItems(attemptId),
  });

  constructor() {
    // The first read of an attempt in progress names what the Motor reserved for it.
    effect(() => {
      const inventory = this.items.hasValue() ? this.items.value() : undefined;
      const challengeId = this.challengeId();
      if (!inventory || !challengeId || this.settled()) return;
      untracked(() => {
        if (this.entered() !== null) return;
        const reserved = reservedFor(inventory.items ?? [], challengeId);
        this.entered.set(reserved);
        saveAttemptItems(this.attemptId(), reserved);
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

  /** The rows to show, or null while there is nothing to tell. */
  protected readonly rows = computed<AttemptItemRow[] | null>(() => {
    const challengeId = this.challengeId();
    if (!this.courseId() || !challengeId || !this.items.hasValue()) return null;
    const inventory = this.items.value()?.items ?? [];
    const settled = this.settled();
    let entered = this.entered();
    if (entered === null && settled) {
      // Opened after the result: only Accounting's record can tell what was spent, and an empty
      // record may just mean Accounting does not send it, so nothing is claimed then.
      const consumed = consumedBy(inventory, challengeId);
      entered = consumed.length > 0 ? consumed : null;
    }
    if (entered === null) return null;
    return entered.map(item => ({
      ...item,
      outcome: settled ? outcomeOf(item, inventory, challengeId) : null,
    }));
  });

  protected readonly pending = computed(
    () => this.rows()?.some(row => row.outcome === 'pending') ?? false,
  );

  protected readonly title = computed(() => {
    if (this.settled()) return 'attemptItems.settledTitle';
    return this.rows()?.length ? 'attemptItems.enteredTitle' : 'attemptItems.noneTitle';
  });

  protected toneOf(outcome: AttemptItemOutcome): 'gold' | 'success' | 'neutral' {
    return OUTCOME_TONE[outcome];
  }
}
