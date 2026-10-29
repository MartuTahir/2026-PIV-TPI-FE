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
  GenericConfirmModal,
  GenericIcon,
  GenericIconButton,
  GenericItemIcon,
  GenericSkeleton,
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
 * them out of RESERVED. Each one shows where it stands, read from the inventory.
 *
 * Closed it is a single line: a button with the sprites and the count that opens the detail.
 * `inline` opens it below the line (classic view, open by default once there is a result);
 * `overlay` opens it floating under the button (arcade view, over the scene). The student can
 * hide it for the attempt after a confirmation. The entry kept by the roadmap draws it at once,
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
    GenericConfirmModal,
    GenericIcon,
    GenericIconButton,
    GenericItemIcon,
    GenericSkeleton,
    HelpHintComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.overlay]': "mode() === 'overlay'",
    '(keydown.escape)': 'closeFromKeyboard()',
  },
  template: `
    @if (rows(); as rows) {
      <div class="attempt-items" data-testid="attempt-items">
        <div class="bar">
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
          <span class="actions">
            <app-help-hint [topic]="help" [placement]="mode() === 'overlay' ? 'bottom' : 'left'" />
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
                  <generic-badge size="sm" [tone]="toneOf(outcome)">
                    {{ 'attemptItems.outcome.' + outcome | t }}
                  </generic-badge>
                } @else {
                  <generic-skeleton class="badge-placeholder" variant="text" [lines]="1" />
                }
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
  styles: `
    :host {
      display: block;
    }

    /* Nothing to show: the host takes no room, nor a gap, in the page's layout. */
    :host(:empty) {
      display: none;
    }

    :host(.overlay) {
      position: relative;
    }

    .bar {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }

    .toggle-content {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }

    .sprites {
      display: inline-flex;
      gap: var(--space-1);
    }

    .count {
      color: var(--tpi-text-secondary);
      font-variant-numeric: tabular-nums;
    }

    .chevron {
      transform: rotate(90deg);
      transition: transform 0.15s ease;
    }

    [aria-expanded='true'] .chevron {
      transform: rotate(-90deg);
    }

    .actions {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      margin-inline-start: auto;
    }

    /* Over the scene the actions stay next to the button: there is no row to push them to. */
    :host(.overlay) .actions {
      margin-inline-start: 0;
    }

    .panel {
      padding-block: var(--space-2);
    }

    .panel[hidden] {
      display: none;
    }

    /* Over the scene the detail floats under the button, on a surface that reads on any backdrop. */
    :host(.overlay) .panel {
      position: absolute;
      inset-block-start: calc(100% + var(--space-2));
      inset-inline-start: 0;
      z-index: 3;
      width: min(22rem, 80vw);
      padding: var(--space-3);
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md);
      background: var(--tpi-surface);
      color: var(--tpi-text);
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

    .badge-placeholder {
      width: 5rem;
    }

    .note {
      margin: var(--space-2) 0 0;
      color: var(--tpi-text-secondary);
    }

    @media (prefers-reduced-motion: reduce) {
      .chevron {
        transition: none;
      }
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
  /** `inline` opens the detail below the line; `overlay` floats it under the button. */
  readonly mode = input<'inline' | 'overlay'>('inline');

  private readonly accounting = inject(AccountingApiService);

  protected readonly items = this.accounting.myItemsResource(() =>
    this.hidden() ? undefined : (this.course() ?? undefined),
  );
  protected readonly help = ACCOUNTING_HELP_TOPICS.itemUse;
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
  /**
   * Closed while the attempt runs, so it does not take room from the questions; open with a
   * result in the classic view. Over the scene it opens only when asked.
   */
  protected readonly expanded = linkedSignal(() => this.settled() && this.mode() === 'inline');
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

  protected toneOf(outcome: AttemptItemOutcome): 'primary' | 'gold' | 'success' | 'neutral' {
    return OUTCOME_TONE[outcome];
  }

  /** `Esc` closes the floating detail and gives the focus back to its button. */
  protected closeFromKeyboard(): void {
    if (this.mode() !== 'overlay' || !this.expanded()) return;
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
