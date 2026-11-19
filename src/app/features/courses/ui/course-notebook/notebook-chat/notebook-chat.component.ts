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
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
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
import { NotebookCounter, NotebookKeyNotice } from '../../../data-access/notebook-usage';
import { NotebookFailure, NotebookFailureDetail } from '../notebook.state';

/** Reasons a student's key fails that have their own text; any other reads as "falló". */
const KEY_FAILURE_REASONS = ['invalid_key', 'rate_limited', 'timeout', 'quota_exhausted'];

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
    GenericBadge,
    GenericCallout,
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
  /** What the header counts: interactions left, an own key with no limit, or nothing. */
  readonly counter = input<NotebookCounter>({ kind: 'none' });
  /** When the interactions start over, already written ("mañana 00:00"). */
  readonly resetsLabel = input('');
  /** Credits left as the backend wrote them; `null` hides the chip. */
  readonly credits = input<string | null>(null);
  readonly keyNotice = input<NotebookKeyNotice | null>(null);
  /** Providers whose key serves the course, already joined. */
  readonly courseProviders = input('');
  /** The student's own keys, in their profile. */
  readonly keysLink = input('');
  /** What the last failed question carried (when it starts over, which key failed and why). */
  readonly failureInfo = input<NotebookFailureDetail | null>(null);
  /** Until when nothing can be sent, already written; empty when nothing blocks. */
  readonly blockedLabel = input('');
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
      this.sending() ||
      this.outOfQuestions() ||
      this.noSourceSelected() ||
      this.tooManySources() ||
      this.blockedLabel() !== '',
  );

  /** "Tu key de OpenAI falló (la key no es válida)…", with the reason in words. */
  protected readonly keyFailureText = computed(() => {
    const info = this.failureInfo();
    const reason =
      info?.reason && KEY_FAILURE_REASONS.includes(info.reason) ? info.reason : 'other';
    return this.i18n.t('courses.notebook.chat.keyFailed', {
      provider: info?.provider ?? this.i18n.t('courses.notebook.key.someProvider'),
      reason: this.i18n.t(`courses.notebook.key.reason.${reason}`),
    });
  });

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
