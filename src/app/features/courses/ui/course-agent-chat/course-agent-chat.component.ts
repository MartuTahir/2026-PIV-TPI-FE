import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericIconButton,
  GenericTextarea,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { errorDetail, errorStatus } from '../../../../core/http/user-error-message';
import { TPipe } from '../../../../core/i18n';
import { stripInlineCitations } from '../../../../shared/agent/agent.models';
import { AgentSourcesComponent } from '../../../../shared/ui/agent-sources/agent-sources.component';
import { AGENT_CHAT_MAX_LENGTH, AgentChatMessage } from '../../data-access/agent-chat.models';
import { AgentChatService } from '../../data-access/agent-chat.service';
import { AgentChatState, agentChatFailure } from './course-agent-chat.state';

let nextId = 0;

/**
 * Private chat of the student with the course agent: a launcher at the bottom right and a
 * non-modal panel, so the student keeps reading the material next to it. It only shows when the
 * server says the chat is available; any other answer leaves the page as it was.
 */
@Component({
  selector: 'app-course-agent-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'close()' },
  imports: [
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericIconButton,
    GenericTextarea,
    GenericTooltip,
    TPipe,
    AgentSourcesComponent,
  ],
  templateUrl: './course-agent-chat.component.html',
  styleUrl: './course-agent-chat.component.css',
})
export class CourseAgentChatComponent {
  readonly cohortId = input.required<string>();

  private readonly service = inject(AgentChatService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly maxLength = AGENT_CHAT_MAX_LENGTH;
  readonly panelId = `agent-chat-panel-${++nextId}`;
  readonly titleId = `${this.panelId}-title`;

  readonly state = new AgentChatState();
  // error-toast-exempt: the widget just does not show when its chat cannot be read.
  readonly chat = this.service.chat(() => this.cohortId());
  /** The server answered 403: this person is not an active student of the course. */
  private readonly forbidden = signal(false);
  /** The question on its way; a change of course drops it, so its answer never lands in another. */
  private inFlight: Subscription | undefined;

  readonly visible = computed(() => !this.forbidden() && this.chat.value()?.available === true);
  readonly creditsLink = computed(() => ['/courses', this.cohortId(), 'my-ai-credits']);

  constructor() {
    effect(() => {
      this.cohortId();
      untracked(() => {
        this.inFlight?.unsubscribe();
        this.state.reset();
        this.forbidden.set(false);
      });
    });
    effect(() => {
      const chat = this.chat.value();
      if (chat) untracked(() => this.state.load(chat));
    });
  }

  /**
   * Messages as they are shown: agent answers without the inline source references their sources
   * already show. Cleaned once per change of the history, not on every render.
   */
  readonly shownMessages = computed<readonly AgentChatMessage[]>(() =>
    this.state
      .messages()
      .map(message =>
        message.role === 'agent'
          ? { ...message, text: stripInlineCitations(message.text, message.citations) }
          : message,
      ),
  );

  toggle(event?: MouseEvent): void {
    if (this.state.open()) this.close(event);
    else this.openPanel();
  }

  openPanel(): void {
    this.state.open.set(true);
    afterNextRender(
      () => {
        this.scrollToEnd();
        this.focusComposerOrLog();
      },
      { injector: this.injector },
    );
  }

  /**
   * Closes the panel. By keyboard the focus goes back to the launcher; after a pointer click it
   * does not: the launcher's tooltip also opens on focus, so it would pop up on its own.
   */
  close(event?: MouseEvent): void {
    if (!this.state.open()) return;
    this.state.open.set(false);
    if (event && event.detail > 0) {
      this.query<HTMLElement>('.agent-chat-launcher')?.blur();
      return;
    }
    afterNextRender(() => this.query<HTMLElement>('.agent-chat-launcher')?.focus(), {
      injector: this.injector,
    });
  }

  /** Enter sends; Shift+Enter (or an IME composition) keeps writing. */
  onComposerKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    this.send();
  }

  /** Sends the draft, or retries the pending question with its key. */
  send(): void {
    const pending = this.state.begin();
    if (!pending) return;
    this.afterRender(() => this.scrollToEnd());
    this.inFlight = this.service
      .ask(this.cohortId(), pending.text, pending.key)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: turn => {
          this.state.succeed(turn);
          this.afterRender(() => this.scrollToEnd());
        },
        error: (error: unknown) => {
          const failure = agentChatFailure(error);
          this.state.fail(failure, errorDetail(error));
          if (failure === 'forbidden') this.forbidden.set(true);
          // A 409 may mean the turn was being saved: the history then brings it back.
          if (failure === 'unavailable' || errorStatus(error) === 409) this.chat.reload();
        },
      });
  }

  /** Retries the failed question; the retry button goes away, so the focus moves to the history. */
  retry(): void {
    this.send();
    this.afterRender(() => this.query<HTMLElement>('.agent-chat-log')?.focus());
  }

  /** The composer when it takes a question; the history when it is disabled (no questions left). */
  private focusComposerOrLog(): void {
    const composer = this.query<HTMLTextAreaElement>('textarea');
    if (composer && !composer.disabled) composer.focus();
    else this.query<HTMLElement>('.agent-chat-log')?.focus();
  }

  private afterRender(fn: () => void): void {
    afterNextRender(fn, { injector: this.injector });
  }

  private scrollToEnd(): void {
    const log = this.query<HTMLElement>('.agent-chat-log');
    if (log) log.scrollTop = log.scrollHeight;
  }

  private query<T extends Element>(selector: string): T | null {
    return this.host.nativeElement.querySelector<T>(selector);
  }
}
