import {
  ChangeDetectionStrategy,
  ElementRef,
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
  GenericButtonStyle,
  GenericConfirmModal,
  GenericIcon,
  GenericIconButton,
  GenericItemIcon,
  GenericSkeleton,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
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
import { SETTLE_RETRY_MS } from '../../data-access/attempt-rewards';

/** An item of the attempt with where it stands; no outcome while the inventory is being read. */
interface AttemptItemRow extends AttemptItem {
  outcome: AttemptItemOutcome | null;
}

/** Badge of each outcome: the label says it, the tone only repeats it. */
const OUTCOME_TONE: Record<AttemptItemOutcome, 'primary' | 'gold' | 'success' | 'neutral'> = {
  reserved: 'primary',
  notTaken: 'neutral',
  consumed: 'gold',
  returned: 'success',
  pending: 'neutral',
};

/** Sprites shown on the closed bar; the count tells the rest. */
const BAR_SPRITES = 4;

let nextId = 0;

/**
 * Which equipped items an attempt entered with, and, once it has a result, which of them the
 * result spent. The items come from the entry question of the roadmap, or from Accounting when it
 * says which challenge reserved them, and are kept for the tab, because a settled attempt moves
 * them out of RESERVED. Each one shows where it stands, read from the inventory; reserved, the
 * normal state while the attempt runs, gets no badge.
 *
 * It is a single line: the hide button and a "?" that says what happens to the items at each
 * moment, then a button with the sprites and the count that opens the detail, floating under it
 * so the line never grows (in the sticky header of the classic view as over the arcade scene).
 * While the result is being settled the inventory is read again on its own, a few times. The
 * student can hide it for the attempt after a confirmation. The entry kept by the roadmap draws it at once,
 * with placeholders until the inventory answers; without items or without the course it renders
 * nothing.
 *
 * Built from `GenericButton` (with `ariaExpanded`/`ariaControls`) because `GenericDisclosure` has
 * no single-line density yet: ui-kit#298.
 */
@Component({
  selector: 'app-attempt-items',
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericConfirmModal,
    GenericIcon,
    GenericIconButton,
    GenericItemIcon,
    GenericSkeleton,
    GenericTooltip,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(keydown.escape)': 'closeFromKeyboard()',
  },
  template: `
    @if (rows(); as rows) {
      <div class="attempt-items" data-testid="attempt-items">
        <div class="bar">
          <button
            genericIconButton
            size="sm"
            type="button"
            [attr.aria-label]="'attemptItems.hide' | t"
            (click)="confirmingHide.set(true)"
          >
            <generic-icon name="close" [size]="16" />
          </button>
          <!-- The same small "?" as the Clásico / Arcade control of the attempt. -->
          <generic-tooltip [text]="helpText()" position="bottom">
            <button
              genericButton
              variant="quiet"
              size="sm"
              iconOnly
              type="button"
              class="help-dot"
              [attr.aria-label]="'attemptItems.help' | t"
            >
              ?
            </button>
          </generic-tooltip>
          <generic-button
            class="toggle"
            variant="ghost"
            size="sm"
            [ariaExpanded]="expanded()"
            [ariaControls]="panelId"
            (click)="expanded.set(!expanded())"
          >
            <span class="toggle-content">
              <span class="sprites" aria-hidden="true">
                @for (row of rows.slice(0, barSprites); track row.id) {
                  @if (row.art; as art) {
                    <generic-item-icon [kind]="art.kind" [tier]="art.tier" [size]="18" />
                  }
                }
              </span>
              <span>{{ title() | t }}</span>
              <span class="count">{{ rows.length }}</span>
              <generic-icon class="chevron" name="chevron" [size]="14" />
            </span>
          </generic-button>
        </div>
        <div class="panel" [id]="panelId" [hidden]="!expanded()">
          <ul class="items">
            @for (row of rows; track row.id) {
              <li class="item">
                @if (row.art; as art) {
                  <generic-item-icon [kind]="art.kind" [tier]="art.tier" [size]="24" />
                }
                <span>{{ row.name }}</span>
                @if (row.outcome; as outcome) {
                  <!-- Reserved is what any item in the attempt is: only the exceptions get a badge. -->
                  @if (outcome !== 'reserved') {
                    <generic-badge size="sm" [tone]="toneOf(outcome)">
                      {{ 'attemptItems.outcome.' + outcome | t }}
                    </generic-badge>
                  }
                } @else {
                  <generic-skeleton class="badge-placeholder" variant="text" [lines]="1" />
                }
              </li>
            }
          </ul>
        </div>
      </div>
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
  styleUrl: './attempt-items.component.css',
})
export class AttemptItemsComponent {
  /** Cohort id of the course; without it nothing is shown. */
  readonly courseId = input<string | null>(null);
  /** Challenge of the attempt. */
  readonly challengeId = input<string | null>(null);
  readonly attemptId = input.required<string>();
  /** True once the attempt has its result: the items are then read again to tell what was spent. */
  readonly settled = input(false);
  /**
   * True once the page knows the attempt is still being answered. Only then are the items
   * Accounting reserved for the challenge taken as the ones it entered with: read before the grade
   * of a finished attempt arrives, they could be another attempt's reservation.
   */
  readonly open = input(false);

  private readonly accounting = inject(AccountingApiService);
  private readonly i18n = inject(I18nPort);

  protected readonly items = this.accounting.myItemsResource(() =>
    this.hidden() ? undefined : (this.course() ?? undefined),
  );
  protected readonly panelId = `attempt-items-${nextId++}`;
  protected readonly barSprites = BAR_SPRITES;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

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
  /** The detail floats over the page, so it opens only when asked. */
  protected readonly expanded = signal(false);
  protected readonly confirmingHide = signal(false);

  constructor() {
    // Without the entry of the roadmap, Accounting can still name what it reserved for the
    // challenge while the attempt is open: it is kept, so the result can tell what became of it.
    effect(() => {
      const inventory = this.items.hasValue() ? this.items.value() : undefined;
      const challengeId = this.challenge();
      if (!inventory || !challengeId || this.settled() || !this.open()) return;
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
    // Items still being settled: read again after a growing wait, until none is left or the
    // retries run out. A new answer of the inventory schedules the next one.
    let retries = 0;
    effect(onCleanup => {
      if (!this.settled() || !this.pending() || this.items.isLoading()) return;
      const wait = SETTLE_RETRY_MS[retries];
      if (wait === undefined) return;
      const timer = setTimeout(() => {
        retries++;
        this.items.reload();
      }, wait);
      onCleanup(() => clearTimeout(timer));
    });
  }

  /**
   * The rows to show, or null while there is nothing to tell (or the attempt used no items). The
   * entry kept on the roadmap is drawn at once; the state of each item comes with the inventory.
   */
  protected readonly rows = computed<AttemptItemRow[] | null>(() => {
    const challengeId = this.challenge();
    if (this.hidden() || !this.course() || !challengeId) return null;
    const loaded = this.items.hasValue();
    const inventory = loaded ? (this.items.value()?.items ?? []) : [];
    const settled = this.settled();
    let entered = this.entered()?.items ?? null;
    if (entered === null && settled && loaded) {
      // Opened after the result: only Accounting's record can tell what was spent.
      entered = consumedBy(inventory, challengeId);
    }
    if (!entered?.length) return null;
    return entered.map(item => ({
      ...item,
      outcome: !loaded
        ? null
        : settled
          ? outcomeOf(item, inventory, challengeId)
          : stateOf(item, inventory),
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

  /** What the "?" says now: how the items are spent, or why they still wait. */
  protected readonly helpText = computed(() => {
    const keys = this.settled()
      ? [this.pending() ? 'attemptItems.pendingNote' : 'attemptItems.settledNote']
      : this.notTaken()
        ? ['attemptItems.spentNote', 'attemptItems.notTakenNote']
        : ['attemptItems.spentNote'];
    return keys.map(key => this.i18n.t(key)).join(' ');
  });

  protected toneOf(outcome: AttemptItemOutcome): 'primary' | 'gold' | 'success' | 'neutral' {
    return OUTCOME_TONE[outcome];
  }

  /** `Esc` closes the floating detail and gives the focus back to its button. */
  protected closeFromKeyboard(): void {
    if (!this.expanded()) return;
    this.expanded.set(false);
    this.host.nativeElement.querySelector<HTMLButtonElement>('.toggle button')?.focus();
  }

  /** Hides the box for the rest of the attempt, once the student confirmed it. */
  protected hide(): void {
    this.confirmingHide.set(false);
    this.hidden.set(true);
    hideAttemptItems(this.attemptId());
  }
}
