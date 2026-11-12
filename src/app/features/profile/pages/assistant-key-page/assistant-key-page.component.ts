import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericConfirmModal,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { LocalDateTimePipe } from '../../../../core/format';
import { TPipe } from '../../../../core/i18n';
import { AssistantKeyFacade } from '../../data-access/assistant-key.facade';

/**
 * Perfil → Mi key de IA: the student stores their own OpenAI or Gemini key for the IDE assistant.
 * The key is write-only. It lives in the input only while the person types and is cleared the
 * moment it is handed to the facade; the screen only ever shows the masked value the backend gives.
 */
@Component({
  selector: 'app-assistant-key-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericConfirmModal,
    GenericInput,
    GenericSelect,
    GenericSkeleton,
    GenericTitle,
    LocalDateTimePipe,
    TPipe,
  ],
  providers: [AssistantKeyFacade],
  templateUrl: './assistant-key-page.component.html',
  styleUrl: './assistant-key-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssistantKeyPageComponent {
  protected readonly facade = inject(AssistantKeyFacade);

  protected readonly provider = linkedSignal(() => this.facade.providers()[0]?.provider ?? '');
  /** The typed key: cleared as soon as an operation starts, never stored anywhere else. */
  protected readonly apiKey = signal('');
  protected readonly consentAccepted = signal(false);
  protected readonly deleteOpen = signal(false);
  private readonly deleteTarget = signal('');

  protected readonly providerOptions = computed<GenericSelectOption[]>(() =>
    this.facade.providers().map(item => ({ value: item.provider, label: item.label })),
  );
  protected readonly storedKey = computed(() => this.facade.keyOf(this.provider()));
  protected readonly busy = computed(() => this.facade.busy() !== null);
  protected readonly canSave = computed(
    () => this.consentAccepted() && this.apiKey().trim().length > 0 && !this.busy(),
  );
  protected readonly canTest = computed(
    () => (this.apiKey().trim().length > 0 || this.storedKey() !== undefined) && !this.busy(),
  );
  protected readonly deleteLabel = computed(() => this.facade.labelOf(this.deleteTarget()));

  constructor() {
    this.facade.load();
  }

  protected save(): void {
    if (!this.canSave()) return;
    this.facade.save(this.provider(), this.apiKey(), this.consentAccepted());
    this.clearKey();
  }

  protected test(): void {
    if (!this.canTest()) return;
    this.facade.test(this.provider(), this.apiKey());
    this.clearKey();
  }

  protected askDelete(provider: string): void {
    this.deleteTarget.set(provider);
    this.deleteOpen.set(true);
  }

  protected confirmDelete(): void {
    this.facade.remove(this.deleteTarget());
    this.deleteTarget.set('');
  }

  private clearKey(): void {
    this.apiKey.set('');
  }
}
