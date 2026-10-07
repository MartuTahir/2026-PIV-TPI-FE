import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { ProviderCredentialSummary } from '../../data-access/llm-provider.models';

const COLUMNS: GenericTableColumn[] = [
  { key: 'credential', header: 'Credencial' },
  { key: 'masked', header: 'Clave' },
  { key: 'active', header: 'Estado' },
  { key: 'actions', header: 'Acciones' },
];

/**
 * Presentational table displaying configured LLM provider credentials.
 * Ensures that secret material is never rendered in cleartext.
 */
@Component({
  selector: 'app-llm-provider-credentials-table',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericTable, GenericTableCell],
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
   * Emitted when user clicks to discover models for a credential.
   */
  readonly discoverModels = output<string>();

  /**
   * Emitted when user clicks to disable a credential.
   */
  readonly disableCredential = output<string>();

  readonly columns = COLUMNS;

  readonly rows = computed<GenericTableRow[]>(() =>
    this.credentials().map(credential => ({
      id: credential.id,
      name: credential.displayName,
      provider: credential.providerKey,
      masked: credential.maskedSecret,
      active: credential.active,
      selected: credential.id === this.selectedCredentialId(),
    })),
  );

  onDiscover(credentialId: unknown): void {
    this.discoverModels.emit(String(credentialId));
  }

  onDisable(credentialId: unknown): void {
    this.disableCredential.emit(String(credentialId));
  }
}
