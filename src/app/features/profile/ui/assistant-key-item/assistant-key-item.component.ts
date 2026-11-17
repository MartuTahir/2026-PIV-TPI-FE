import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { LocalDateTimePipe } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  ProviderCardAction,
  LlmProviderCardComponent,
} from '../../../admin/slices/09-llm-providers/ui/llm-provider-card/llm-provider-card.component';
import {
  ProviderCard,
  ProviderTestState,
} from '../../../admin/slices/09-llm-providers/data-access/llm-provider.models';
import { AssistantKeyItem } from '../../data-access/assistant-key.models';

/**
 * One stored key of the student, drawn with the provider card of the admin panel: name, mask and
 * status, and a menu to replace or test it. Next to it go its place in the order (primary or
 * backup), the delete button, which is always there, and the facts of the key on demand. The key
 * itself never reaches this piece, only its mask.
 */
@Component({
  selector: 'app-assistant-key-item',
  imports: [GenericBadge, GenericButton, LlmProviderCardComponent, LocalDateTimePipe, TPipe],
  templateUrl: './assistant-key-item.component.html',
  styleUrl: './assistant-key-item.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssistantKeyItemComponent {
  private readonly i18n = inject(I18nPort);

  readonly storedKey = input.required<AssistantKeyItem>();
  readonly label = input.required<string>();
  /** Whether some course admits the provider, so the key can be replaced here. */
  readonly offered = input(true);
  /** `false` when the organization no longer offers the provider: the key stays, is not used. */
  readonly keyOffered = input(true);
  /** How many of the student's courses use this key right now. */
  readonly courseCount = input(0);
  /** Whether the card shows its drag handle (there is another key to swap places with). */
  readonly sortable = input(false);
  readonly busy = input(false);

  readonly rotate = output<void>();
  readonly test = output<void>();
  readonly remove = output<void>();
  readonly promote = output<void>();
  readonly moveRequested = output<-1 | 1>();

  protected readonly detailOpen = signal(false);

  protected readonly card = computed<ProviderCard>(() => {
    const key = this.storedKey();
    return {
      id: key.provider,
      providerKey: key.provider,
      displayName: this.label(),
      configuration: {},
      mask: key.maskedKey,
      state: 'ACTIVE',
      createdAt: key.createdAt ?? '',
      rotatedAt: key.rotatedAt,
      models: [],
      usage: [],
    };
  });

  /** A key with failures or suspended shows as a red badge on the card. */
  protected readonly health = computed<ProviderTestState | null>(() => {
    const status = this.storedKey().status;
    return status === 'ACTIVE'
      ? null
      : { status: 'error', message: this.i18n.t(`profile.assistantKey.status.${status}`) };
  });

  protected readonly usage = computed(() => {
    const count = this.courseCount();
    const key = count === 0 ? 'none' : count === 1 ? 'one' : 'many';
    return this.i18n.t(`profile.assistantKey.item.usage.${key}`, { count });
  });

  protected readonly problem = computed(() => {
    const key = this.storedKey();
    if (key.status === 'SUSPENDED') return 'profile.assistantKey.suspended';
    if (key.status === 'FAILING' && key.lastFailureReason) {
      return `profile.assistantKey.failure.${key.lastFailureReason}`;
    }
    return null;
  });

  protected onAction(action: ProviderCardAction): void {
    if (action === 'detail') this.detailOpen.update(open => !open);
    else if (action === 'rotate') this.rotate.emit();
    else if (action === 'test') this.test.emit();
  }
}
