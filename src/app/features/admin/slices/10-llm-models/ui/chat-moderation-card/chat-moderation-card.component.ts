import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  type ButtonVariant,
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericDrawer,
  GenericPopover,
  GenericSelect,
  type GenericSelectOption,
  GenericSkeleton,
  GenericSpinner,
  GenericStatusIcon,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import type { HelpTopic } from '../../../../../../core/ui/help-hint/help-hint.models';
import { ProviderTestState } from '../../../09-llm-providers/ui/llm-provider-card/llm-provider-card.component';
import { LLM_MODELS_HELP_TOPICS } from '../../help-topics';
import {
  FunctionDraft,
  MAX_CHAT_MODERATION_BACKUPS,
  ModelChoice,
  sameDraft,
} from '../../data-access/function-models.models';

/**
 * "Moderador del chat": the classifier that reviews the chat between people.
 * Card displays summary information and opens a GenericDrawer on click to configure models.
 */
@Component({
  selector: 'app-chat-moderation-card',
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericDrawer,
    GenericPopover,
    GenericSelect,
    GenericSkeleton,
    GenericSpinner,
    GenericStatusIcon,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './chat-moderation-card.component.html',
  styleUrl: './chat-moderation-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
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

  readonly drawerOpen = signal(false);
  readonly helpOpen = signal(false);
  readonly drawerHelpOpen = signal(false);
  readonly pipelineHelpOpen = signal(false);

  readonly name = computed(() => this.i18n.t('admin.llm.chatModeration.name'));
  readonly description = computed(() => this.i18n.t('admin.llm.chatModeration.description'));

  readonly helpTopic = computed<HelpTopic>(() => LLM_MODELS_HELP_TOPICS.chatModeration);

  readonly principalModelInfo = computed(() => {
    const ref = this.draft().principal;
    if (!ref) {
      return null;
    }
    const choice = this.choices().find(c => c.ref === ref);
    if (choice) {
      return { provider: choice.providerName, model: choice.modelId };
    }
    const [provider, model] = ref.split('|');
    return { provider: provider ?? '', model: model ?? ref };
  });

  readonly backupCount = computed(() => {
    return this.draft().backups.filter((b): b is string => !!b).length;
  });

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
  readonly principalOptions = computed(() => this.options());
  readonly backupOptions = computed(() => this.options());

  readonly principalDisplayLabel = computed(() => {
    const ref = this.draft().principal;
    if (!ref) {
      return this.i18n.t('admin.llm.functions.noModelAssigned');
    }
    const choice = this.choices().find(c => c.ref === ref);
    return choice ? `${choice.providerName} · ${choice.modelId}` : ref;
  });

  readonly backupDisplayLabel = computed(() => {
    const ref = this.draft().backups[0];
    if (!ref) {
      return this.i18n.t('admin.llm.functions.noBackupAssigned');
    }
    const choice = this.choices().find(c => c.ref === ref);
    return choice ? `${choice.providerName} · ${choice.modelId}` : ref;
  });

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

  testButtonVariant(ref: string | null): ButtonVariant {
    const result = this.testOf(ref);
    if (!result) {
      return 'secondary';
    }
    if (result.status === 'ok') {
      return 'success';
    }
    if (result.status === 'error') {
      return 'danger';
    }
    return 'secondary';
  }

  /** @param ref picked model, or empty */
  pickPrincipal(ref: string): void {
    this.draft.update(draft => ({ ...draft, principal: ref || null }));
  }

  /** @param ref picked model, or empty to go without a backup */
  pickBackup(ref: string): void {
    this.draft.update(draft => ({ ...draft, backups: ref ? [ref] : [] }));
  }

  removeBackup(): void {
    this.draft.update(draft => ({ ...draft, backups: [] }));
  }

  openDrawer(): void {
    this.drawerOpen.set(true);
  }

  saveOrClose(): void {
    if (this.dirty() && this.canSave()) {
      this.saveAndClose();
    } else {
      this.closeDrawer();
    }
  }

  onDrawerClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.classList.contains('backdrop')) {
      this.saveOrClose();
    }
  }

  onEscape(): void {
    if (this.drawerOpen()) {
      this.saveOrClose();
    }
  }

  closeDrawer(): void {
    this.discard();
    this.drawerOpen.set(false);
  }

  saveAndClose(): void {
    this.save();
    if (this.canSave()) {
      this.drawerOpen.set(false);
    }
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
  private options(): GenericSelectOption[] {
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
          ...(fits(choice) && true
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
