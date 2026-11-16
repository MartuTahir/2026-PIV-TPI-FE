import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericCopyButton,
  GenericCountdownTimer,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  ChatGptCodexLoginFacade,
  ChatGptCodexLoginPhase,
} from '../../data-access/chatgpt-codex-login.facade';
import { AssistantKeyItem } from '../../data-access/assistant-key.models';

/**
 * Card of "Mi key de IA" that connects the student's ChatGPT account (Codex) by device login: it
 * asks a code from ChatGPT, walks the person through the page, the sign-in, the code and the way
 * back, and shows the phase the facade reports until the account is connected.
 */
@Component({
  selector: 'app-chatgpt-codex-connect',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericCopyButton,
    GenericCountdownTimer,
    GenericSpinner,
    TPipe,
  ],
  templateUrl: './chatgpt-codex-connect.component.html',
  styleUrl: './chatgpt-codex-connect.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatGptCodexConnectComponent {
  protected readonly login = inject(ChatGptCodexLoginFacade);

  /** The saved ChatGPT key of the student, when there is one to reconnect. */
  readonly storedKey = input<AssistantKeyItem | undefined>(undefined);

  protected readonly consentAccepted = signal(false);
  protected readonly canStart = computed(
    () =>
      this.consentAccepted() &&
      (this.login.phase() === 'idle' || this.login.phase() === 'connected'),
  );

  private readonly startButton = viewChild<unknown, ElementRef<HTMLElement>>('startButton', {
    read: ElementRef,
  });
  private readonly consentBox = viewChild<unknown, ElementRef<HTMLElement>>('consentBox', {
    read: ElementRef,
  });
  private readonly stepsHeading = viewChild<ElementRef<HTMLElement>>('stepsHeading');
  private readonly injector = inject(Injector);

  constructor() {
    let previous: ChatGptCodexLoginPhase | null = null;
    effect(() => {
      const phase = this.login.phase();
      if (phase === previous) return;
      const wasWaiting = previous === 'waiting';
      previous = phase;
      if (phase === 'idle') {
        this.consentAccepted.set(false);
        if (wasWaiting) afterNextRender(() => this.focusStart(), { injector: this.injector });
      }
      if (phase === 'waiting') {
        afterNextRender(() => this.stepsHeading()?.nativeElement.focus(), {
          injector: this.injector,
        });
      }
    });
  }

  /**
   * Puts the cursor on the main button, e.g. after "Reemplazar key" on the stored key. The button
   * cannot take the focus until the consent is accepted, so the consent box takes it instead.
   */
  focusStart(): void {
    if (this.canStart()) {
      this.startButton()?.nativeElement.querySelector('button')?.focus();
      return;
    }
    this.consentBox()?.nativeElement.querySelector('input')?.focus();
  }

  /** Label of the main button: reconnecting when the account is already saved. */
  protected readonly startLabel = computed(() =>
    this.storedKey()
      ? 'profile.assistantKey.codex.actions.reconnect'
      : 'profile.assistantKey.codex.actions.connect',
  );
}
