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
  GenericButtonStyle,
  GenericIconButton,
  GenericInput,
  GenericSelect,
  GenericSpinner,
  GenericTooltip,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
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
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericIconButton,
    GenericInput,
    GenericSelect,
    GenericSpinner,
    GenericTooltip,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './external-groups-form.component.html',
  styleUrl: './external-groups-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExternalGroupsFormComponent {
  private readonly i18n = inject(I18nPort);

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

  readonly telegramInviteUrl = linkedSignal(() => this.initialTelegramUrl());
  readonly telegramThreadId = linkedSignal(() => this.initialTelegramThreadId()?.toString() ?? '');
  readonly discordInviteUrl = linkedSignal(() => this.initialDiscordUrl());
  readonly discordThreadId = linkedSignal(() => this.initialDiscordThreadId() ?? '');
  readonly discordThreadName = linkedSignal(() => this.initialDiscordThreadName() ?? '');
  readonly discordChannelId = linkedSignal(() => this.initialDiscordChannelId() ?? '');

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

  /** The bot setup instructions, shown from the "?" instead of as a paragraph. */
  readonly botSetupHelp = computed(() => {
    this.i18n.lang();
    return [
      'notifications.externalGroups.setupLead',
      'notifications.externalGroups.setupStep1',
      'notifications.externalGroups.setupStep2',
      'notifications.externalGroups.setupStep3',
      'notifications.externalGroups.setupStep4',
      'notifications.externalGroups.setupStep5',
    ]
      .map(key => this.i18n.t(key))
      .join(' ');
  });

  submit(): void {
    const rawTelegramThread = this.telegramThreadId().trim();
    const telegramThreadNum =
      rawTelegramThread.length > 0 && !isNaN(Number(rawTelegramThread))
        ? Number(rawTelegramThread)
        : null;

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

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
