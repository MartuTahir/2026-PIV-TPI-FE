import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  viewChild,
  Injector,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCoinCounter,
  GenericEmptyState,
  GenericIcon,
  GenericIconButton,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { AppTimePipe } from '../../../../../core/format';
import { AgentSourcesComponent } from '../../../../../shared/ui/agent-sources/agent-sources.component';
import { AGENT_CHAT_MAX_LENGTH, AgentChatMessage } from '../../../data-access/agent-chat.models';
import { NotebookConversation } from '../../../data-access/notebook.models';
import { NotebookFailure } from '../notebook.state';

/** The "conversation" the select stands for when none is picked: the implicit, default one. */
export const DEFAULT_CONVERSATION = '';

/**
 * The chat of the notebook: the conversation selector, the questions left, the log with its
 * citations and the composer. Presentational: the page owns the state and does the asking.
 */
@Component({
  selector: 'app-notebook-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AgentSourcesComponent,
    AppTimePipe,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCoinCounter,
    GenericEmptyState,
    GenericIcon,
    GenericIconButton,
    GenericSelect,
    GenericSpinner,
    GenericTextarea,
    RouterLink,
    TPipe,
  ],
  templateUrl: './notebook-chat.component.html',
  styleUrl: './notebook-chat.component.css',
})
export class NotebookChatComponent {
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);

  readonly courseName = input('');
  readonly messages = input.required<readonly AgentChatMessage[]>();
  readonly pendingText = input<string | null>(null);
  readonly sending = input(false);
  readonly failure = input<NotebookFailure | null>(null);
  readonly failureDetail = input<string | null>(null);
  readonly canRetry = input(false);
  readonly canSend = input(false);
  readonly remaining = input(0);
  readonly dailyQuota = input(0);
  readonly selectedCount = input(0);
  readonly outOfQuestions = input(false);
  readonly noSourceSelected = input(false);
  readonly tooManySources = input(false);
  readonly maxOwnSources = input(10);
  readonly creditsLink = input<readonly string[]>([]);
  readonly conversations = input<readonly NotebookConversation[]>([]);
  /** Id of the conversation on screen; `''` is the default one. */
  readonly conversationId = input(DEFAULT_CONVERSATION);
  readonly conversationBusy = input(false);
  readonly conversationFailed = input(false);
  readonly draft = model('');

  readonly send = output<void>();
  readonly retry = output<void>();
  readonly conversationChange = output<string>();
  readonly newConversation = output<void>();
  readonly deleteConversation = output<void>();

  protected readonly maxLength = AGENT_CHAT_MAX_LENGTH;
  private readonly log = viewChild<ElementRef<HTMLElement>>('log');

  protected readonly conversationOptions = computed<GenericSelectOption[]>(() => [
    { value: DEFAULT_CONVERSATION, label: this.i18n.t('courses.notebook.chat.default') },
    ...this.conversations().map(item => ({ value: item.id, label: item.title })),
  ]);

  protected readonly canDelete = computed(() => this.conversationId() !== DEFAULT_CONVERSATION);

  protected readonly composerDisabled = computed(
    () =>
      this.sending() || this.outOfQuestions() || this.noSourceSelected() || this.tooManySources(),
  );

  constructor() {
    // The newest message is always in view: a long answer or a new turn scrolls the log down.
    effect(() => {
      this.messages();
      this.sending();
      afterNextRender(
        () => {
          const element = this.log()?.nativeElement;
          if (element) element.scrollTop = element.scrollHeight;
        },
        { injector: this.injector },
      );
    });
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    if (this.canSend()) this.send.emit();
  }

  protected pickConversation(id: string): void {
    this.conversationChange.emit(id);
  }
}
