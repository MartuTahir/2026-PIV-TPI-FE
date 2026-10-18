import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericAvatar,
  GenericBadge,
  GenericDisclosure,
  GenericDropdown,
  GenericMenuItem,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { keyDateText, ProviderCard, usageLabel } from '../../data-access/llm-provider.models';

/** Result of the last "Probar conexión" of a provider. */
export type ProviderTestState =
  | { readonly status: 'running' }
  | { readonly status: 'ok'; readonly latencyMs: number }
  | { readonly status: 'error'; readonly message: string };

/** Menu actions of a provider card. */
export type ProviderCardAction = 'edit' | 'rotate' | 'test' | 'remove';

/**
 * One configured provider as the approved mockup shows it: name, protocol and destination, the
 * masked key with its load or rotation date, status, an actions menu and the "Usado por" line.
 * `layout="row"` is the dense variant of the list view: same data, same actions.
 */
@Component({
  selector: 'app-llm-provider-card',
  imports: [GenericAvatar, GenericBadge, GenericDisclosure, GenericDropdown, GenericSpinner, TPipe],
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

  /** "Rotada el …" or "Cargada el …". */
  readonly keyDate = computed(() => keyDateText(this.card(), this.i18n, formatDate));

  /** Badge of the status column: the last test, or "Activo". */
  readonly testBadge = computed<{ tone: 'success' | 'danger'; text: string } | null>(() => {
    const result = this.test();
    if (result?.status === 'running') {
      return null;
    }
    if (result?.status === 'error') {
      return { tone: 'danger', text: result.message };
    }
    if (result?.status === 'ok') {
      return {
        tone: 'success',
        text: this.i18n.t('admin.llm.common.testOk', { ms: result.latencyMs }),
      };
    }
    return { tone: 'success', text: this.i18n.t('admin.llm.providers.card.active') };
  });

  readonly usages = computed(() =>
    this.card().usage.map(usage => ({
      key: `${usage.function}-${usage.role}-${usage.deploymentId}-${usage.courseCohortId ?? ''}`,
      label: usageLabel(usage, this.i18n),
      modelId: usage.modelId,
      course: usage.courseCohortId !== null,
    })),
  );

  /** Closed disclosure line: which functions use the provider. */
  readonly usageSummary = computed(() =>
    this.usages()
      .map(usage => usage.label)
      .join(' · '),
  );

  readonly menuItems = computed<GenericMenuItem[]>(() => {
    const items: GenericMenuItem[] = [];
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
}
