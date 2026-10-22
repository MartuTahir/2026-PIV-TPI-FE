import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericAvatar,
  GenericBadge,
  GenericDropdown,
  GenericMenuItem,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ProviderCard } from '../../data-access/llm-provider.models';

/** Result of the last "Probar conexión" of a provider. */
export type ProviderTestState =
  | { readonly status: 'running' }
  | { readonly status: 'ok'; readonly latencyMs: number }
  | { readonly status: 'error'; readonly message: string };

/** Menu actions of a provider card. */
export type ProviderCardAction = 'detail' | 'edit' | 'rotate' | 'test' | 'remove';

/** Badge of a provider status: the result of its last test, or "Activo". */
export interface ProviderStatusBadge {
  readonly tone: 'success' | 'danger';
  readonly text: string;
}

/**
 * Badge for the status of a provider, shared by the card and the detail drawer.
 *
 * @param test result of the last test, if any
 * @param i18n translation port
 * @returns the badge, or null while a test is running (the spinner shows instead)
 */
export function providerStatusBadge(
  test: ProviderTestState | null,
  i18n: Pick<I18nPort, 't'>,
): ProviderStatusBadge | null {
  if (test?.status === 'running') {
    return null;
  }
  if (test?.status === 'error') {
    return { tone: 'danger', text: test.message };
  }
  if (test?.status === 'ok') {
    return { tone: 'success', text: i18n.t('admin.llm.common.testOk', { ms: test.latencyMs }) };
  }
  return { tone: 'success', text: i18n.t('admin.llm.providers.card.active') };
}

/** Controls of the card that keep their own click instead of opening the detail. */
const OWN_CONTROLS = 'a, button, generic-button, generic-dropdown, input, select, textarea';

/**
 * One configured provider, reduced to what tells it apart: name, protocol and destination, status
 * and how many functions use it, with the actions in its ⋮ menu. The rest (key, dates, models and
 * who uses each one) lives in the detail drawer, which opens from "Ver detalle" in the menu or by
 * clicking anywhere on the card. `layout="row"` is the dense variant of the list view.
 */
@Component({
  selector: 'app-llm-provider-card',
  imports: [GenericAvatar, GenericBadge, GenericDropdown, GenericSpinner, TPipe],
  templateUrl: './llm-provider-card.component.html',
  styleUrl: './llm-provider-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmProviderCardComponent {
  private readonly i18n = inject(I18nPort);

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

  readonly action = output<ProviderCardAction>();

  /** Badge of the status column: the last test, or "Activo". */
  readonly testBadge = computed(() => providerStatusBadge(this.test(), this.i18n));

  /** "Usado por 2 funciones", or "Sin uso" when no function uses the provider. */
  readonly usageText = computed(() => {
    const count = this.card().usage.length;
    if (count === 0) {
      return this.i18n.t('admin.llm.providers.card.notInUse');
    }
    return this.i18n.t(
      count === 1 ? 'admin.llm.providers.card.inUseOne' : 'admin.llm.providers.card.inUseMany',
      { count },
    );
  });

  readonly menuItems = computed<GenericMenuItem[]>(() => {
    const items: GenericMenuItem[] = [
      { id: 'detail', label: this.i18n.t('admin.llm.providers.card.detail') },
    ];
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
    if (!this.builtin()) {
      items.push({
        id: 'remove',
        label: this.i18n.t('admin.llm.providers.card.remove'),
        danger: true,
      });
    }
    return items;
  });

  /** @param item the picked menu entry */
  pick(item: GenericMenuItem): void {
    this.action.emit(item.id as ProviderCardAction);
  }

  /**
   * A click anywhere on the card opens its detail, except on its own controls (the ⋮ menu). It
   * is a shortcut for the pointer: the keyboard reaches the same detail through "Ver detalle".
   *
   * @param event the click on the card
   */
  onCardClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (target?.closest(OWN_CONTROLS)) {
      return;
    }
    this.action.emit('detail');
  }
}
