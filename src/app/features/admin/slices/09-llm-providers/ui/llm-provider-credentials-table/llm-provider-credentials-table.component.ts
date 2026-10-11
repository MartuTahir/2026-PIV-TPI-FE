import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericMenuItem,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { RowActionsMenuComponent } from '../../../../../../core/ui/row-actions-menu/row-actions-menu.component';
import { DiscoveredModel, ProviderCredentialSummary } from '../../data-access/llm-provider.models';

const COLUMNS: GenericTableColumn[] = [
  { key: 'credential', header: 'Credencial' },
  { key: 'masked', header: 'Clave' },
  { key: 'active', header: 'Estado' },
  { key: 'models', header: 'Modelos' },
  { key: 'actions', header: 'Acciones', align: 'right', width: '1%' },
];

/**
 * Presentational table displaying configured LLM provider credentials.
 * Ensures that secret material is never rendered in cleartext.
 */
@Component({
  selector: 'app-llm-provider-credentials-table',
  standalone: true,
  imports: [GenericBadge, GenericTable, GenericTableCell, RowActionsMenuComponent],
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
   * Models already discovered, by credential id.
   */
  readonly modelsByCredential = input<Record<string, DiscoveredModel[]>>({});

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

  readonly columns = COLUMNS;

  readonly rows = computed<GenericTableRow[]>(() =>
    this.credentials().map(credential => ({
      id: credential.id,
      name: credential.displayName,
      provider: credential.providerKey,
      masked: credential.maskedSecret,
      active: credential.active,
      selected: credential.id === this.selectedCredentialId(),
      models: (this.modelsByCredential()[credential.id] ?? []).map(m => m.displayName).join('|'),
    })),
  );

  onDiscover(credentialId: unknown): void {
    if (this.busy()) {
      return;
    }
    this.discoverModels.emit(String(credentialId));
  }

  /** Actions of a row: discovery needs an active credential; disabling only applies to active ones. */
  menuFor(row: GenericTableRow): GenericMenuItem[] {
    const items: GenericMenuItem[] = [
      { id: 'discover', label: 'Descubrir modelos', disabled: this.busy() || !row['active'] },
    ];
    if (row['active']) {
      items.push({ id: 'disable', label: 'Desactivar', disabled: this.busy() });
    }
    return items;
  }

  onAction(credentialId: unknown, action: string): void {
    if (action === 'discover') {
      this.onDiscover(credentialId);
    } else if (action === 'disable') {
      this.onDisable(credentialId);
    }
  }

  chips(models: unknown): string[] {
    return String(models).split('|').filter(Boolean);
  }

  onDisable(credentialId: unknown): void {
    if (this.busy()) {
      return;
    }
    this.disableCredential.emit(String(credentialId));
  }
}
