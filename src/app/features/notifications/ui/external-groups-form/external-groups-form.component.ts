import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';

import { GenericButton, GenericInput, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';
import type {
  TelegramBindCodeResponse,
  UpdateExternalGroupRequest,
} from '../../data-access/external-groups.model';

/** Docente form for Telegram and Discord URLs, topics, threads, plus the bot bind-code action. */
@Component({
  selector: 'app-external-groups-form',
  standalone: true,
  imports: [GenericInput, GenericButton, GenericSpinner, HelpHintComponent, TPipe],
  templateUrl: './external-groups-form.component.html',
  styleUrl: './external-groups-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExternalGroupsFormComponent {
  readonly saving = input(false);
  readonly bind = input<TelegramBindCodeResponse | null>(null);
  readonly initialTelegramUrl = input('');
  readonly initialTelegramThreadId = input<number | null>(null);
  readonly initialDiscordUrl = input('');
  readonly initialDiscordWebhookUrl = input('');
  readonly initialDiscordThreadId = input<string | null>(null);
  readonly initialDiscordThreadName = input<string | null>(null);
  readonly disabled = input(false);

  readonly saved = output<UpdateExternalGroupRequest>();
  readonly requestBindCode = output<void>();

  readonly telegramInviteUrl = linkedSignal(() => this.initialTelegramUrl());
  readonly telegramThreadId = linkedSignal(() => this.initialTelegramThreadId()?.toString() ?? '');
  readonly discordInviteUrl = linkedSignal(() => this.initialDiscordUrl());
  readonly discordWebhookUrl = linkedSignal(() => this.initialDiscordWebhookUrl());
  readonly discordThreadId = linkedSignal(() => this.initialDiscordThreadId() ?? '');
  readonly discordThreadName = linkedSignal(() => this.initialDiscordThreadName() ?? '');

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
    const rawTelegramThread = this.telegramThreadId().trim();
    const telegramThreadNum =
      rawTelegramThread.length > 0 && !isNaN(Number(rawTelegramThread))
        ? Number(rawTelegramThread)
        : null;

    this.saved.emit({
      telegram_invite_url: emptyToNull(this.telegramInviteUrl()),
      telegram_thread_id: telegramThreadNum,
      discord_invite_url: emptyToNull(this.discordInviteUrl()),
      discord_webhook_url: emptyToNull(this.discordWebhookUrl()),
      discord_thread_id: emptyToNull(this.discordThreadId()),
      discord_thread_name: emptyToNull(this.discordThreadName()),
    });
  }
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
