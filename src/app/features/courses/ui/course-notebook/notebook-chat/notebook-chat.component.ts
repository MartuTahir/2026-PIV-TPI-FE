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
  GenericSpinner,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { AutoGrowTextareaDirective } from '../../../../../core/ui/auto-grow-textarea/auto-grow-textarea.directive';
import { AppTimePipe } from '../../../../../core/format';
import { AgentSourcesComponent } from '../../../../../shared/ui/agent-sources/agent-sources.component';
import { AGENT_CHAT_MAX_LENGTH, AgentChatMessage } from '../../../data-access/agent-chat.models';
import { NotebookFailure } from '../notebook.state';

/** The id that stands for the implicit, default conversation, which the backend does not list. */
export const DEFAULT_CONVERSATION = '';

/**
 * The chat of the notebook: the conversation on screen with its history and actions, the
 * questions left, the log with its citations and the composer. Presentational: the page owns the state and does the asking.
 */
@Component({
  selector: 'app-notebook-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AgentSourcesComponent,
    AppTimePipe,
    AutoGrowTextareaDirective,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCoinCounter,
    GenericEmptyState,
    GenericIcon,
    GenericIconButton,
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
  /** The question waits the seconds it can be undone in: it was not sent yet. */
  readonly queued = input(false);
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
  /** Id of the conversation on screen; `''` is the default one. */
  readonly conversationId = input(DEFAULT_CONVERSATION);
  /** Title of the conversation on screen; empty for the default one. */
  readonly conversationTitle = input('');
  /** Conversations besides the default one, as the history button counts them. */
  readonly historyCount = input(0);
  readonly historyOpen = input(false);
  readonly conversationBusy = input(false);
  readonly conversationFailed = input(false);
  /** Ids of the summaries saved as notes in this visit, so their button says so. */
  readonly savedSummaries = input<ReadonlySet<string>>(new Set());
  readonly draft = model('');

  readonly send = output<void>();
  readonly retry = output<void>();
  /** Takes back the question still waiting to be sent. */
  readonly undo = output<void>();
  readonly openHistory = output<void>();
  readonly newConversation = output<void>();
  readonly renameConversation = output<void>();
  readonly deleteConversation = output<void>();
  /** Cancels the question already sent and still being answered. */
  readonly cancelQuestion = output<void>();
  /** Deletes the messages of the conversation on screen. */
  readonly clearChat = output<void>();
  /** Saves a summary of the agent as an own note. */
  readonly saveSummary = output<AgentChatMessage>();
  /** Opens the tutor profile of the conversation on screen. */
  readonly openProfile = output<void>();

  protected readonly maxLength = AGENT_CHAT_MAX_LENGTH;
  /** The counter only shows once the question nears the limit: until then it is noise. */
  protected readonly nearLimit = computed(() => this.draft().length >= this.maxLength * 0.8);
  private readonly log = viewChild<ElementRef<HTMLElement>>('log');

  protected readonly heading = computed(
    () => this.conversationTitle() || this.i18n.t('courses.notebook.chat.default'),
  );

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
}
