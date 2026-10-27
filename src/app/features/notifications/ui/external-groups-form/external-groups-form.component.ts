import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
  type WritableSignal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericInput,
  GenericSelect,
  GenericSpinner,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { AppDateTimePipe } from '../../../../core/format';
import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';
import type {
  DiscordBotInviteResponse,
  DiscordGuildChannelView,
  TelegramBindCodeResponse,
  UpdateExternalGroupRequest,
} from '../../data-access/external-groups.model';
import { telegramAppHref } from '../../data-access/telegram-app-link';

/** Docente form: student invite links, Telegram bind-code, Discord bot invite and channel. */
@Component({
  selector: 'app-external-groups-form',
  standalone: true,
  imports: [
    AppDateTimePipe,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericInput,
    GenericSelect,
    GenericSpinner,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './external-groups-form.component.html',
  styleUrl: './external-groups-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExternalGroupsFormComponent {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  readonly saving = input(false);
  readonly bind = input<TelegramBindCodeResponse | null>(null);
  readonly discordInvite = input<DiscordBotInviteResponse | null>(null);
  readonly invitingDiscord = input(false);
  readonly initialTelegramUrl = input('');
  readonly initialTelegramThreadId = input<number | null>(null);
  readonly initialDiscordUrl = input('');
  readonly initialDiscordThreadId = input<string | null>(null);
  readonly initialDiscordThreadName = input<string | null>(null);
  readonly initialDiscordChannelId = input<string | null>(null);
  readonly discordGuildId = input<string | null>(null);
  readonly discordBotReady = input(false);
  readonly discordChannels = input<readonly DiscordGuildChannelView[]>([]);
  readonly disabled = input(false);

  readonly saved = output<UpdateExternalGroupRequest>();
  readonly requestBindCode = output<void>();
  readonly requestDiscordInvite = output<void>();
  readonly requestRefresh = output<void>();

  readonly telegramOpenHref = computed(() => telegramAppHref(this.bind()?.deep_link));

  // A reload of the saved groups ("Actualizar estado", back from inviting the bot) must not
  // overwrite what the person already typed.
  readonly telegramInviteUrl = savedField(
    () => this.initialTelegramUrl(),
    value => value,
  );
  readonly telegramThreadId = savedField(
    () => this.initialTelegramThreadId(),
    value => value?.toString() ?? '',
  );
  readonly discordInviteUrl = savedField(
    () => this.initialDiscordUrl(),
    value => value,
  );
  readonly discordThreadId = savedField(
    () => this.initialDiscordThreadId(),
    value => value ?? '',
  );
  readonly discordThreadName = savedField(
    () => this.initialDiscordThreadName(),
    value => value ?? '',
  );
  readonly discordChannelId = savedField(
    () => this.initialDiscordChannelId(),
    value => value ?? '',
  );

  /** Set by the first save, so the topic error shows from then on and updates live. */
  readonly submitAttempted = signal(false);
  /**
   * The Telegram topic is optional, but a typed one must be its number: saving anything else would
   * send `null` and erase the topic already saved.
   */
  readonly telegramThreadIdError = computed(() => {
    const raw = this.telegramThreadId().trim();
    return this.submitAttempted() && raw.length > 0 && topicNumber(raw) === null
      ? 'notifications.externalGroups.telegramThreadIdInvalid'
      : '';
  });
  private readonly telegramThreadField = viewChild<GenericInput>('telegramThreadField');

  readonly channelOptions = computed<GenericSelectOption[]>(() =>
    this.discordChannels().map(channel => ({ value: channel.id, label: `#${channel.name}` })),
  );

  readonly telegramTopicTopic: HelpTopic = {
    id: 'telegramTopic',
    titleKey: 'notifications.help.telegramTopicTitle',
    stepKeys: ['notifications.help.telegramTopicStep1', 'notifications.help.telegramTopicStep2'],
  };

  readonly discordThreadTopic: HelpTopic = {
    id: 'discordThread',
    titleKey: 'notifications.help.discordThreadTitle',
    stepKeys: ['notifications.help.discordThreadStep1', 'notifications.help.discordThreadStep2'],
  };

  submit(): void {
    this.submitAttempted.set(true);
    const rawTelegramThread = this.telegramThreadId().trim();
    const telegramThreadNum = rawTelegramThread.length > 0 ? topicNumber(rawTelegramThread) : null;
    if (rawTelegramThread.length > 0 && telegramThreadNum === null) {
      // Wait for the error to render so the screen reader reads it with the field.
      afterNextRender(
        () => {
          const id = this.telegramThreadField()?.inputId;
          if (id) this.document.getElementById(id)?.focus();
        },
        { injector: this.injector },
      );
      return;
    }

    this.saved.emit({
      telegram_invite_url: emptyToNull(this.telegramInviteUrl()),
      telegram_thread_id: telegramThreadNum,
      discord_invite_url: emptyToNull(this.discordInviteUrl()),
      discord_thread_id: emptyToNull(this.discordThreadId()),
      discord_thread_name: emptyToNull(this.discordThreadName()),
      discord_channel_id: emptyToNull(this.discordChannelId()),
    });
  }
}

/**
 * A field that starts from the saved value and follows it when the server sends a new one, unless
 * the person already changed it.
 */
function savedField<T>(saved: () => T, toText: (value: T) => string): WritableSignal<string> {
  return linkedSignal<T, string>({
    source: saved,
    computation: (value, previous) =>
      previous && previous.value !== toText(previous.source) ? previous.value : toText(value),
  });
}

/** The Telegram topic id written in the field, or `null` when it is not a whole number. */
function topicNumber(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
