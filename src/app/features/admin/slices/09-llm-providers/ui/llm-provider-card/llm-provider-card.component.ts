import { CdkDragHandle } from '@angular/cdk/drag-drop';
import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';

import {
  GenericAvatar,
  GenericButtonStyle,
  GenericDropdown,
  GenericMenuItem,
  GenericProgress,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { formatUsd } from '../../../17-ai-consumption/data-access/decimal-usd';
import {
  keyFundsMeter,
  ProviderCard,
  ProviderTestState,
} from '../../data-access/llm-provider.models';
import { LlmProviderStatusComponent } from '../llm-provider-status/llm-provider-status.component';

// The test result moved to the models; it stays importable from here for the screens that used it.
export type { ProviderTestState } from '../../data-access/llm-provider.models';

/** Menu actions of a provider card. */
export type ProviderCardAction =
  'detail' | 'edit' | 'rotate' | 'test' | 'topUp' | 'correctFunds' | 'remove';

/**
 * One configured provider, reduced to what tells it apart: name, protocol and destination, status
 * and how many functions use it, with the actions in its ⋮ menu. The rest (key, dates, models and
 * who uses each one) lives in the detail drawer.
 *
 * The provider name is the card's primary action: a real button that opens the detail, whose hit
 * area covers the whole card, so a click anywhere on it opens the detail too. The ⋮ menu sits
 * above that area and keeps its own clicks. "Ver detalle" in the menu is the same action.
 * `layout="row"` is the dense variant of the list view.
 *
 * Under the usage goes the approximate balance of the key ("Saldo aprox.: US$ 12 de US$ 20"), in
 * red once it is spent, with "Agregar saldo" and "Corregir saldo" in the menu.
 */
@Component({
  selector: 'app-llm-provider-card',
  imports: [
    CdkDragHandle,
    GenericAvatar,
    GenericButtonStyle,
    GenericDropdown,
    GenericProgress,
    LlmProviderStatusComponent,
    TPipe,
  ],
  templateUrl: './llm-provider-card.component.html',
  styleUrl: './llm-provider-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(pointerdown)': 'rememberSelection()', '(document:pointerup)': 'endGesture()' },
})
export class LlmProviderCardComponent {
  /** The selected text when the current pointer gesture began; null outside a gesture. */
  private selectionAtPointerDown: string | null = null;
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);

  readonly card = input.required<ProviderCard>();
  /** Protocol display name ("OpenAI compatible", "Anthropic"...). */
  readonly protocolName = input.required<string>();
  /** Host the provider calls, or a note when it runs inside llm-service. */
  readonly destination = input.required<string>();
  readonly needsKey = input(true);
  /** Built-in providers (ONNX local) cannot be edited or removed. */
  readonly builtin = input(false);
  /** With the Vault down, rotating is blocked. */
  readonly vaultDown = input(false);
  readonly test = input<ProviderTestState | null>(null);
  readonly layout = input<'card' | 'row'>('card');
  /** Whether the detail of this provider is open: the drawer then announces the test result. */
  readonly detailOpen = input(false);
  /** Whether whoever looks can load the balance of the key (a course teacher only sees it). */
  readonly fundsEditable = input(true);
  /** Whether whoever looks may edit, rotate, test or remove the provider; else only the detail. */
  readonly editable = input(true);

  /** Whether the card shows its drag handle (the panel lets the person reorder the providers). */
  readonly sortable = input(false);

  /**
   * What the key spent this month, already formatted ("US$ 8,40"). Only the teacher's own keys
   * have it: the card then leads with it, instead of how many functions use the provider.
   */
  readonly spent = input<string | null>(null);

  readonly action = output<ProviderCardAction>();
  /** The handle was used with the keyboard: the panel moves the card one place. */
  readonly moveRequested = output<-1 | 1>();

  private readonly openButton = viewChild.required<ElementRef<HTMLButtonElement>>('openButton');
  private readonly menu = viewChild(GenericDropdown);

  /** "Usado por 2 funciones", or "Sin uso" when no function uses the provider. */
  readonly usageText = computed(() => {
    const count = this.card().usage?.length ?? 0;
    if (count === 0) {
      return this.i18n.t('admin.llm.providers.card.notInUse');
    }
    return this.i18n.t(
      count === 1 ? 'admin.llm.providers.card.inUseOne' : 'admin.llm.providers.card.inUseMany',
      { count },
    );
  });

  /** The balance line, or null when llm-service does not send one (or the key costs nothing). */
  readonly balance = computed<{ readonly text: string; readonly spent: boolean } | null>(() => {
    const funds = this.card().funds;
    if (!funds || this.builtin()) {
      return null;
    }
    if (!funds.lastMovement) {
      return { text: this.i18n.t('admin.llm.providers.card.balanceNotLoaded'), spent: false };
    }
    const locale = this.i18n.locale();
    return {
      text: this.i18n.t('admin.llm.providers.card.balance', {
        remaining: formatUsd(funds.remainingUsd, locale),
        funded: formatUsd(funds.fundedUsd, locale),
      }),
      spent: Number(funds.remainingUsd) < 0,
    };
  });

  /** The bar of the balance: only a key with a loaded balance has one. */
  readonly meter = computed(() => (this.builtin() ? null : keyFundsMeter(this.card().funds)));

  readonly menuItems = computed<GenericMenuItem[]>(() => {
    const items: GenericMenuItem[] = [
      { id: 'detail', label: this.i18n.t('admin.llm.providers.card.detail') },
    ];
    if (!this.editable()) {
      if (this.balance() && this.fundsEditable()) {
        items.push(
          { id: 'topUp', label: this.i18n.t('admin.llm.providers.card.topUp') },
          { id: 'correctFunds', label: this.i18n.t('admin.llm.providers.card.correctFunds') },
        );
      }
      return items;
    }
    if (!this.builtin()) {
      items.push({ id: 'edit', label: this.i18n.t('admin.llm.providers.card.edit') });
    }
    if (this.needsKey()) {
      items.push({
        id: 'rotate',
        label: this.i18n.t('admin.llm.providers.card.rotate'),
        disabled: this.vaultDown(),
      });
    }
    items.push({ id: 'test', label: this.i18n.t('admin.llm.providers.card.test') });
    if (this.balance() && this.fundsEditable()) {
      items.push(
        { id: 'topUp', label: this.i18n.t('admin.llm.providers.card.topUp') },
        { id: 'correctFunds', label: this.i18n.t('admin.llm.providers.card.correctFunds') },
      );
    }
    if (!this.builtin()) {
      items.push({
        id: 'remove',
        label: this.i18n.t('admin.llm.providers.card.remove'),
        danger: true,
      });
    }
    return items;
  });

  constructor() {
    effect(() => {
      this.layout();
      untracked(() => this.closeMenu());
    });
    // When the detail closes, focus comes back to the provider name, the card's own way into it,
    // whether the detail was opened from the name, the card or the ⋮ menu (whose entry is gone).
    let wasOpen = false;
    effect(() => {
      const open = this.detailOpen();
      if (wasOpen && !open) {
        untracked(() =>
          afterNextRender(() => this.openButton().nativeElement.focus(), {
            injector: this.injector,
          }),
        );
      }
      wasOpen = open;
    });
  }

  /**
   * Keyboard alternative to dragging the card.
   *
   * @param event the arrow key
   * @param offset -1 to move the card earlier, 1 later
   */
  onMoveKey(event: Event, offset: -1 | 1): void {
    event.preventDefault();
    this.moveRequested.emit(offset);
  }

  /** Release the UI-kit menu overlay before a view or route change. */
  closeMenu(): void {
    this.menu()?.open.set(false);
  }

  /** @param item the picked menu entry */
  pick(item: GenericMenuItem): void {
    this.action.emit(item.id as ProviderCardAction);
  }

  /** Called on pointerdown anywhere in the card, so the click can tell what this gesture selected. */
  rememberSelection(): void {
    this.selectionAtPointerDown = this.document.getSelection()?.toString() ?? '';
  }

  /**
   * The pointer went up somewhere: the gesture is over. The click that closes it fires right after
   * the pointerup, in the same task, so forgetting on the next one keeps it for that click and
   * drops it when the gesture ended off the name (menu, card body, a drag).
   */
  endGesture(): void {
    if (this.selectionAtPointerDown !== null) {
      setTimeout(() => (this.selectionAtPointerDown = null));
    }
  }

  /**
   * The provider name, or a click anywhere on the card, opens the detail. A click that ends a
   * text selection made in this same gesture does not: the admin was copying, not opening. An
   * older selection does not block it (a button click does not clear it, so it would keep every
   * card shut), and neither does any selection on a keyboard activation (`detail` 0), even when an
   * earlier pointer gesture ended somewhere else and never reached here.
   *
   * @param event the click on the provider name
   */
  openDetail(event: MouseEvent): void {
    const before = this.selectionAtPointerDown;
    this.selectionAtPointerDown = null;
    const now = this.document.getSelection()?.toString() ?? '';
    if (event.detail !== 0 && before !== null && now !== '' && now !== before) {
      return;
    }
    this.action.emit('detail');
  }
}
