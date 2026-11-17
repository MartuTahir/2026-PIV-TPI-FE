import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { GenericBadge, GenericButton, GenericCard } from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { AssistantKeyItem, AssistantKeyStatus } from '../../data-access/assistant-key.models';

/** A stored key as the connections tab lists it. */
export interface ConnectionKeyRow {
  readonly provider: string;
  readonly label: string;
  readonly mask: string;
  readonly addedOn: string | null;
  readonly badge: {
    readonly tone: 'success' | 'neutral' | 'gold' | 'danger';
    readonly key: string;
  };
}

/** Badge of a stored key: its health, or "unused" when it works but nothing has called it yet. */
export function keyBadge(key: AssistantKeyItem): ConnectionKeyRow['badge'] {
  const byStatus: Record<AssistantKeyStatus, ConnectionKeyRow['badge']> = {
    ACTIVE: key.lastUsedAt
      ? { tone: 'success', key: 'profile.assistantKey.status.ACTIVE' }
      : { tone: 'neutral', key: 'profile.connections.unused' },
    FAILING: { tone: 'gold', key: 'profile.assistantKey.status.FAILING' },
    SUSPENDED: { tone: 'danger', key: 'profile.assistantKey.status.SUSPENDED' },
  };
  return byStatus[key.status];
}

/**
 * "Claves de IA" card of the profile's connections tab. Presentational: it lists the keys it is
 * given (or says there are none) and asks the page to open the screen where they are managed.
 */
@Component({
  selector: 'app-connections-ai-keys-card',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericCard, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './connections-ai-keys-card.component.html',
  styleUrl: './connections-ai-keys-card.component.css',
})
export class ConnectionsAiKeysCardComponent {
  private readonly format = inject(RegionalFormatService);
  private readonly i18n = inject(I18nPort);

  /** Stored keys; empty shows the explanation instead. */
  readonly keys = input<readonly ConnectionKeyRow[]>([]);
  /** Text of the card when there is no list to show (no keys yet, or keys managed elsewhere). */
  readonly description = input('');
  /** Label of the button that opens the management screen. */
  readonly actionLabel = input('');

  readonly manage = output<void>();

  protected readonly rows = computed(() =>
    this.keys().map(key => ({
      ...key,
      meta: key.addedOn
        ? this.i18n.t('profile.connections.keyMeta', {
            mask: key.mask,
            date: this.format.date(key.addedOn),
          })
        : key.mask,
    })),
  );
}
