import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericDataItem,
  GenericDataList,
  GenericDataValue,
  GenericDrawer,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { keyDateText, ProviderCard, usageLabel } from '../../data-access/llm-provider.models';
import {
  providerStatusBadge,
  ProviderTestState,
} from '../llm-provider-card/llm-provider-card.component';

/**
 * Read-only detail of one provider, beside the list: status, protocol and destination, the masked
 * key with its load or rotation date, the registered models and which functions use them. The
 * card only keeps the essentials; everything else is here.
 */
@Component({
  selector: 'app-llm-provider-detail-drawer',
  imports: [
    GenericBadge,
    GenericDataList,
    GenericDataValue,
    GenericDrawer,
    GenericSpinner,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './llm-provider-detail-drawer.component.html',
  styleUrl: './llm-provider-detail-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmProviderDetailDrawerComponent {
  private readonly i18n = inject(I18nPort);

  readonly card = input.required<ProviderCard>();
  /** Protocol display name ("OpenAI compatible", "Anthropic"...). */
  readonly protocolName = input.required<string>();
  /** Host the provider calls, or a note when it runs inside llm-service. */
  readonly destination = input.required<string>();
  readonly needsKey = input(true);
  readonly test = input<ProviderTestState | null>(null);

  readonly closed = output<void>();

  /** Badge of the status: the last test, or "Activo". */
  readonly statusBadge = computed(() => providerStatusBadge(this.test(), this.i18n));

  /** Protocol, destination and key of the provider. */
  readonly facts = computed<GenericDataItem[]>(() => {
    const card = this.card();
    const facts: GenericDataItem[] = [
      { label: this.i18n.t('admin.llm.providers.detail.protocol'), value: this.protocolName() },
      {
        key: 'destination',
        label: this.i18n.t('admin.llm.providers.detail.destination'),
        value: this.destination(),
      },
    ];
    if (this.needsKey()) {
      facts.push(
        { key: 'mask', label: this.i18n.t('admin.llm.providers.detail.key'), value: card.mask },
        {
          label: this.i18n.t('admin.llm.providers.detail.keyDate'),
          value: keyDateText(card, this.i18n, formatDate),
        },
      );
    } else {
      facts.push({
        label: this.i18n.t('admin.llm.providers.detail.key'),
        value: this.i18n.t('admin.llm.providers.card.noKey'),
      });
    }
    return facts;
  });

  /** Models registered for the provider, with their type. */
  readonly models = computed(() =>
    this.card().models.map(model => ({
      id: model.id,
      modelId: model.modelId,
      kind: this.i18n.t(
        model.kind === 'embedding'
          ? 'admin.llm.providers.detail.kindEmbedding'
          : 'admin.llm.providers.detail.kindChat',
      ),
    })),
  );

  /** Functions that use one of the provider's models, globally or in a course. */
  readonly usages = computed(() =>
    this.card().usage.map(usage => ({
      key: `${usage.function}-${usage.role}-${usage.deploymentId}-${usage.courseCohortId ?? ''}`,
      label: usageLabel(usage, this.i18n),
      modelId: usage.modelId,
      course: usage.courseCohortId !== null,
    })),
  );
}
