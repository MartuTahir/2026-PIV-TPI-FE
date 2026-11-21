import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericAvatar,
  GenericBadge,
  GenericDataItem,
  GenericDataList,
  GenericDataValue,
  GenericDrawer,
  GenericProgress,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { formatUsd } from '../../../17-ai-consumption/data-access/decimal-usd';
import {
  keyDateText,
  keyFundsMeter,
  modelKindLabel,
  ProviderCard,
  ProviderTestState,
  usageLabel,
} from '../../data-access/llm-provider.models';
import { displayUrl } from '../../data-access/llm-provider-presets';
import { LlmProviderStatusComponent } from '../llm-provider-status/llm-provider-status.component';

/**
 * Read-only detail of one provider, beside the list: the state llm-service reports and the last
 * test, protocol, destination and base URL, the masked key with its load or rotation date, the
 * registered models and which functions use them. The card only keeps the essentials; everything
 * else is here.
 */
@Component({
  selector: 'app-llm-provider-detail-drawer',
  imports: [
    GenericAvatar,
    GenericBadge,
    GenericDataList,
    GenericDataValue,
    GenericDrawer,
    GenericProgress,
    HelpHintComponent,
    LlmProviderStatusComponent,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './llm-provider-detail-drawer.component.html',
  styleUrl: './llm-provider-detail-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmProviderDetailDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regional = inject(RegionalFormatService);

  readonly card = input.required<ProviderCard>();
  /** Protocol display name ("OpenAI compatible", "Anthropic"...). */
  readonly protocolName = input.required<string>();
  /** Host the provider calls, or a note when it runs inside llm-service. */
  readonly destination = input.required<string>();
  /** Whether the protocol takes a key; built-in providers (ONNX local) do not. */
  readonly needsKey = input.required<boolean>();
  readonly test = input<ProviderTestState | null>(null);
  /** What the key spent this month, already formatted; only a teacher's own keys have it. */
  readonly spent = input<string | null>(null);

  readonly closed = output<void>();

  /** The bar of the balance: only a key with a loaded balance has one. */
  readonly meter = computed(() => keyFundsMeter(this.card().funds));

  /** The approximate balance, or the note that none was loaded yet. */
  readonly remainingText = computed(() => {
    const funds = this.card().funds;
    if (!funds?.lastMovement) {
      return this.i18n.t('admin.llm.providers.card.balanceNotLoaded');
    }
    return formatUsd(funds.remainingUsd, this.i18n.locale());
  });

  /** "de US$ 20,00": how much was loaded, under the bar. */
  readonly fundedText = computed(() => {
    const funds = this.card().funds;
    return funds
      ? this.i18n.t('admin.llm.providers.detail.ofFunded', {
          funded: formatUsd(funds.fundedUsd, this.i18n.locale()),
        })
      : '';
  });

  /** Protocol, destination, base URL and key of the provider. */
  readonly facts = computed<GenericDataItem[]>(() => {
    const card = this.card();
    const facts: GenericDataItem[] = [
      { label: this.i18n.t('admin.llm.providers.detail.protocol'), value: this.protocolName() },
      {
        key: 'mono',
        label: this.i18n.t('admin.llm.providers.detail.destination'),
        value: this.destination(),
      },
    ];
    const baseUrl = card.configuration?.['baseUrl'];
    if (baseUrl) {
      facts.push({
        key: 'mono',
        label: this.i18n.t('admin.llm.providers.detail.baseUrl'),
        value: displayUrl(baseUrl),
        wide: true,
      });
    }
    if (!this.needsKey()) {
      facts.push({
        label: this.i18n.t('admin.llm.providers.detail.key'),
        value: this.i18n.t('admin.llm.providers.detail.noKey'),
      });
      return facts;
    }
    facts.push(
      { key: 'mask', label: this.i18n.t('admin.llm.providers.detail.key'), value: card.mask },
      {
        label: this.i18n.t('admin.llm.providers.detail.keyDate'),
        value: keyDateText(card, this.i18n, value => this.regional.date(value)),
      },
    );
    return facts;
  });

  /** Models registered for the provider, with their type. */
  readonly models = computed(() => {
    const grouped = new Map<string, Set<string>>();
    for (const model of this.card().models ?? []) {
      const kinds = grouped.get(model.modelId) ?? new Set<string>();
      kinds.add(modelKindLabel(model.kind, this.i18n));
      grouped.set(model.modelId, kinds);
    }
    return Array.from(grouped, ([modelId, kinds]) => ({ modelId, kinds: [...kinds] }));
  });

  /** Functions that use one of the provider's models, globally or in a course. */
  readonly usages = computed(() =>
    (this.card().usage ?? []).map(usage => ({
      label: usageLabel(usage, this.i18n),
      modelId: usage.modelId,
      course: usage.courseCohortId !== null,
    })),
  );
}
