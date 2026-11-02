import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericDropdown,
  GenericMenuItem,
  GenericTableAction,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { statementText } from '../../data-access/statement-code';
import { TheoryItemSummary, theoryItemTypeLabel } from '../../data-access/theory-bank.models';
import {
  BankRowAction,
  formatBankDate,
  formatCategories,
  formatUsage,
  formatVersion,
  typeTone,
} from '../theory-bank-table/theory-bank-table.component';

/** What a card shows of its question, already in words. */
interface BankCard {
  item: TheoryItemSummary;
  statement: string;
  type: string;
  version: string;
  categories: string;
  usage: string;
  used: boolean;
  edited: string;
}

/**
 * The page of the bank as a grid of cards, the same questions, order and actions as the table.
 * Presentational: the title of each card opens the question and its menu holds the rest.
 */
@Component({
  selector: 'app-theory-bank-cards',
  imports: [GenericBadge, GenericButtonStyle, GenericCard, GenericDropdown, TPipe],
  template: `
    <ul
      class="cards"
      [style.grid-template-columns]="'repeat(' + columns() + ', minmax(0, 1fr))'"
      [attr.aria-label]="'theoryBankUi.cards.label' | t"
    >
      @for (card of cards(); track card.item.itemId) {
        <li [class.is-marked]="card.item.itemId === selectedId()">
          <generic-card padding="md">
            <div class="card">
              <div class="card-top">
                <div class="card-badges">
                  <generic-badge size="sm" [tone]="toneOf(card.item)">
                    {{ card.type }}
                  </generic-badge>
                  <generic-badge
                    size="sm"
                    [tone]="card.used ? 'primary' : 'neutral'"
                    [appearance]="card.used ? 'soft' : 'outline'"
                  >
                    {{ card.usage }}
                  </generic-badge>
                </div>
                <span class="card-version">{{ card.version }}</span>
                <generic-dropdown
                  class="card-menu"
                  iconOnly
                  align="right"
                  [label]="'theoryBankUi.table.actions' | t"
                  [items]="menuItems()"
                  (itemSelect)="onAction($event, card.item)"
                />
              </div>
              <h3 class="card-title">
                <button
                  genericButton
                  type="button"
                  variant="link"
                  class="card-open"
                  (click)="open.emit(card.item)"
                >
                  {{ card.statement }}
                </button>
              </h3>
              <p class="card-categories">{{ card.categories }}</p>
              <div class="card-foot">
                <span class="card-date">{{ card.edited }}</span>
              </div>
            </div>
          </generic-card>
        </li>
      }
    </ul>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      /* As many columns as the page measured fit; one until it says. */
      .cards {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-4);
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .cards > li {
        display: grid;
        min-width: 0;
        border-radius: var(--tpi-radius-md);
      }

      /* The open question, or the one just saved: outlined, besides being announced by the page. */
      .cards > li.is-marked {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 2px;
      }

      /* A grid host stretches the kit's card to the height of the row, so a row lines up. */
      generic-card {
        display: grid;
      }

      .card {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
        height: 100%;
        min-width: 0;
      }

      .card-top {
        display: flex;
        align-items: center;
        gap: var(--space-2);
      }

      .card-badges {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
        min-width: 0;
      }

      .card-version {
        margin-left: auto;
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
      }

      .card-menu {
        position: relative;
        z-index: 2;
        flex: 0 0 auto;
      }

      .card-title {
        margin: 0;
        font-size: var(--fs-body);
        font-weight: 600;
      }

      /*
       * The statement is the button that opens the question: it reads like a title, in the text
       * colour, and shows it is clickable with the underline on hover and the focus ring.
       */
      .card-title .card-open {
        height: auto;
        padding: 0;
        color: var(--tpi-text);
        font-weight: 600;
        text-align: start;
        text-decoration: none;
        white-space: normal;
        overflow-wrap: anywhere;
        /* Two lines at most, so every card has the height the page measures. */
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        overflow: hidden;
      }

      .card-title .card-open:hover {
        text-decoration: underline;
      }

      /* The existing title button owns the full card hit area; the action menu stays above it. */
      .card-title .card-open::after {
        position: absolute;
        z-index: 1;
        inset: 0;
        content: '';
      }

      .card-title .card-open:focus-visible {
        outline: none;
      }

      .card-title .card-open:focus-visible::after {
        border-radius: var(--tpi-radius-md);
        outline: 2px solid var(--tpi-primary);
        outline-offset: 2px;
      }

      .card-categories {
        margin: 0;
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
      }

      .card-foot {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: var(--space-2);
        margin-top: auto;
      }

      .card-date {
        color: var(--tpi-text-secondary);
        font-size: var(--fs-small);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryBankCardsComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  /** Questions of the current page, in the order the backend sent them. */
  readonly items = input.required<readonly TheoryItemSummary[]>();

  /** Actions of the menu of each card, the same as the rows of the table. */
  readonly actions = input<GenericTableAction[]>([]);

  /** The question to mark as the current one (open, or just saved), or null. */
  readonly selectedId = input<number | null>(null);

  /** Columns of the grid: as many as fit the page, which measures them. */
  readonly columns = input(1);

  /** Emitted with the question whose title was clicked. */
  readonly open = output<TheoryItemSummary>();

  /** Emitted with an action chosen in the menu of a card. */
  readonly action = output<BankRowAction>();

  /** The visible actions, as menu entries. */
  readonly menuItems = computed((): GenericMenuItem[] =>
    this.actions()
      .filter(action => !action.hidden)
      .map(({ id, label, danger }) => ({ id, label, danger })),
  );

  /** The questions in words, one card each. */
  readonly cards = computed((): BankCard[] => {
    this.i18n.lang();
    return this.items().map(item => ({
      item,
      statement: statementText(item.statement),
      type: theoryItemTypeLabel(this.i18n, item.type),
      version: formatVersion(this.i18n, item),
      categories: formatCategories(this.i18n, item),
      usage: formatUsage(this.i18n, item.usedInContents),
      used: item.usedInContents > 0,
      edited: this.i18n.t('theoryBankUi.cards.edited', {
        date: formatBankDate(item.createdAt, this.regionalFormat),
      }),
    }));
  });

  /**
   * Tone of the type badge of a question.
   * @param item the question
   * @returns the tone of its type family
   */
  toneOf(item: TheoryItemSummary): ReturnType<typeof typeTone> {
    return typeTone(item.type);
  }

  /**
   * Forwards an action chosen in the menu of a card, with its question.
   * @param menuItem the chosen entry
   * @param item the question of the card
   */
  onAction(menuItem: GenericMenuItem, item: TheoryItemSummary): void {
    this.action.emit({ id: menuItem.id, item });
  }
}
