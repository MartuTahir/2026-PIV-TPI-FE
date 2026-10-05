import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { ProviderCredentialSummary } from '../../data-access/llm-provider.models';

/**
 * Presentational table displaying configured LLM provider credentials.
 * Ensures that secret material is never rendered in cleartext.
 */
@Component({
  selector: 'app-llm-provider-credentials-table',
  standalone: true,
  imports: [GenericBadge, GenericButton],
  templateUrl: './llm-provider-credentials-table.component.html',
  styleUrl: './llm-provider-credentials-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmProviderCredentialsTableComponent {
  /**
   * List of configured credentials.
   */
  readonly credentials = input.required<ProviderCredentialSummary[]>();

  /**
   * Currently active/selected credential ID.
   */
  readonly selectedCredentialId = input<string | null>(null);

  /**
   * Whether an action is in progress, preventing duplicate clicks.
   */
  readonly busy = input<boolean>(false);

  /**
   * Emitted when user clicks to discover models for a credential.
   */
  readonly discoverModels = output<string>();

  /**
   * Emitted when user clicks to disable a credential.
   */
  readonly disableCredential = output<string>();

  onDiscover(credentialId: string): void {
    if (this.busy()) {
      return;
    }
    this.discoverModels.emit(credentialId);
  }

  onDisable(credentialId: string): void {
    if (this.busy()) {
      return;
    }
    this.disableCredential.emit(credentialId);
  }
}
