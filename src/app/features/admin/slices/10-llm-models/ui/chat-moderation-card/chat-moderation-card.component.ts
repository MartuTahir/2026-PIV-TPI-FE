import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericSelect,
  type GenericSelectOption,
  GenericSkeleton,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import {
  FunctionDraft,
  MAX_CHAT_MODERATION_BACKUPS,
  ModelChoice,
  sameDraft,
} from '../../data-access/function-models.models';
import { ProviderTestState } from '../../../09-llm-providers/ui/llm-provider-card/llm-provider-card.component';

/**
 * "Moderador del chat": the classifier that reviews the chat between people. The admin picks the
 * principal, which decides, and at most one backup, which answers when the principal fails (only
 * moderation classifiers, of different kinds: the back answers 422 otherwise). Without an
 * assignment the llm-service configuration rules, as before.
 */
@Component({
  selector: 'app-chat-moderation-card',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericSelect,
    GenericSkeleton,
    GenericSpinner,
    TPipe,
  ],
  templateUrl: './chat-moderation-card.component.html',
  styleUrl: './chat-moderation-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatModerationCardComponent {
  private readonly i18n = inject(I18nPort);

  /** The assignment is still loading. */
  readonly loading = input(false);
  /** The assignment could not be read (not because there is none): the selectors stay hidden. */
  readonly failed = input(false);
  /** Every model of the platform; the card keeps the moderation classifiers. */
  readonly choices = input<readonly ModelChoice[]>([]);
  /** Providers that already hold 3 registered models: their unregistered models are disabled. */
  readonly fullProviders = input<readonly string[]>([]);
  /** What is assigned today: the principal and, at most, one backup. */
  readonly saved = input<FunctionDraft>({ principal: null, backups: [] });
  readonly busy = input(false);
  /** "Probar" results by selector value, from the panel. */
  readonly tests = input<Readonly<Record<string, ProviderTestState>>>({});
  readonly saveRequested = output<FunctionDraft>();
  readonly testRequested = output<string>();
  /** "Reintentar" after the assignment failed to load. */
  readonly retry = output<void>();

  /** `saved` by value: a new object with the same models must not reset the draft. */
  private readonly savedValue = computed(() => this.saved(), { equal: sameDraft });
  readonly draft = linkedSignal<FunctionDraft>(() => this.savedValue());
  readonly principal = computed(() => this.draft().principal);
  readonly backup = computed(() => this.draft().backups[0] ?? null);
  /** Whether an assignment is saved; without one the llm-service configuration rules. */
  readonly assigned = computed(() => !!this.savedValue().principal);
  readonly dirty = computed(() => !sameDraft(this.draft(), this.savedValue()));
  readonly sameModel = computed(() => !!this.principal() && this.principal() === this.backup());
  /** Like the function cards: "Activo", or "Sin guardar" while the selectors have changes. */
  readonly status = computed<{ tone: 'success' | 'primary'; text: string }>(() =>
    this.dirty()
      ? { tone: 'primary', text: this.i18n.t('admin.llm.functions.unsaved') }
      : { tone: 'success', text: this.i18n.t('admin.llm.functions.active') },
  );
  readonly canSave = computed(() => !this.busy() && !!this.principal() && !this.sameModel());

  private readonly classifiers = computed(() =>
    this.choices().filter(choice => choice.kind === 'moderation'),
  );
  readonly hasClassifiers = computed(() => this.classifiers().length > 0);
  readonly principalOptions = computed(() => this.optionsFor(this.principal()));
  readonly backupOptions = computed(() => this.optionsFor(this.backup()));

  /**
   * @param ref selector value
   * @returns the connection test of its model, if one was run
   */
  testOf(ref: string | null): ProviderTestState | null {
    return ref ? (this.tests()[ref] ?? null) : null;
  }

  /**
   * @param result a finished test
   * @returns its badge text
   */
  testText(result: ProviderTestState): string {
    if (result.status === 'ok') {
      return this.i18n.t('admin.llm.common.testOk', { ms: result.latencyMs });
    }
    return result.status === 'error' ? result.message : '';
  }

  /** @param ref picked model, or empty */
  pickPrincipal(ref: string): void {
    this.draft.update(draft => ({ ...draft, principal: ref || null }));
  }

  /** @param ref picked model, or empty to go without a backup */
  pickBackup(ref: string): void {
    this.draft.update(draft => ({ ...draft, backups: ref ? [ref] : [] }));
  }

  discard(): void {
    this.draft.set(this.savedValue());
  }

  save(): void {
    if (this.canSave()) {
      this.saveRequested.emit({
        principal: this.principal(),
        backups: this.draft().backups.slice(0, MAX_CHAT_MODERATION_BACKUPS),
      });
    }
  }

  /**
   * The classifiers recommended for the chat moderation go first, with a badge. The picked row
   * already carries the listbox check, so it gets no badge: it would sit out of line.
   *
   * @param picked what the selector has now
   * @returns the options of one selector
   */
  private optionsFor(picked: string | null): GenericSelectOption[] {
    const full = new Set(this.fullProviders());
    const recommended = this.i18n.t('admin.llm.functions.recommended');
    const fits = (choice: ModelChoice): boolean =>
      choice.recommendedFor.includes('SOCIAL_MODERATION');
    return [...this.classifiers()]
      .sort((a, b) => Number(fits(b)) - Number(fits(a)))
      .map(choice => {
        const blocked = choice.deploymentId === null && full.has(choice.credentialId);
        return {
          value: choice.ref,
          label:
            `${choice.providerName} · ${choice.modelId}` +
            (blocked ? ` ${this.i18n.t('admin.llm.functions.limitReached')}` : ''),
          disabled: blocked,
          // A text badge with its own accessible name, not only a color or the star.
          ...(fits(choice) && choice.ref !== picked
            ? {
                badge: {
                  label: `☆ ${recommended}`,
                  tone: 'primary' as const,
                  ariaLabel: recommended,
                },
              }
            : {}),
        };
      });
  }
}
