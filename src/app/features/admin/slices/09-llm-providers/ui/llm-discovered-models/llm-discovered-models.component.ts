import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard } from '@2026-p4-fe/ui';

import { DiscoveredModel, TestModelResponse } from '../../data-access/llm-provider.models';

/**
 * Presentational card listing the models discovered through one credential:
 * name, model id, description and context window, each with a connectivity
 * test and a shortcut to register it (FX-08). It never calls the backend: the
 * page wires the outputs.
 */
@Component({
  selector: 'app-llm-discovered-models',
  imports: [GenericBadge, GenericButton, GenericCard],
  templateUrl: './llm-discovered-models.component.html',
  styleUrl: './llm-discovered-models.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmDiscoveredModelsComponent {
  /** Friendly name of the credential the models were discovered through. */
  readonly credentialName = input.required<string>();

  /** Models discovered through the credential. */
  readonly models = input.required<DiscoveredModel[]>();

  /** Id of the model whose connectivity test is in flight, or null. */
  readonly testingModelId = input<string | null>(null);

  /** Result of the last connectivity test, or null. */
  readonly testResult = input<TestModelResponse | null>(null);

  /** Emitted when the user runs a connectivity test on a model. */
  readonly testModel = output<DiscoveredModel>();

  /** Emitted when the user asks to register a model. */
  readonly registerModel = output<DiscoveredModel>();
}
