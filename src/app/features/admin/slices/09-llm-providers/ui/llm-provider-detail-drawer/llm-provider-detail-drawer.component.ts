import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericDataItem,
  GenericDataList,
  GenericDataValue,
  GenericDrawer,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import {
  keyDateText,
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
    GenericBadge,
    GenericDataList,
    GenericDataValue,
    GenericDrawer,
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

  readonly closed = output<void>();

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
  readonly models = computed(() =>
    (this.card().models ?? []).map(model => ({
      modelId: model.modelId,
      kind: modelKindLabel(model.kind, this.i18n),
    })),
  );

  /** Functions that use one of the provider's models, globally or in a course. */
  readonly usages = computed(() =>
    (this.card().usage ?? []).map(usage => ({
      label: usageLabel(usage, this.i18n),
      modelId: usage.modelId,
      course: usage.courseCohortId !== null,
    })),
  );
}
