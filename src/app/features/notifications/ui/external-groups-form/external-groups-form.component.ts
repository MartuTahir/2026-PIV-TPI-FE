import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';
import type {
  TelegramBindCodeResponse,
  UpdateExternalGroupRequest,
} from '../../data-access/external-groups.model';
import { telegramAppHref } from '../../data-access/telegram-app-link';

/** Docente form: student invite links and Telegram bind-code. */
@Component({
  selector: 'app-external-groups-form',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericInput,
    GenericSpinner,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './external-groups-form.component.html',
  styleUrl: './external-groups-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExternalGroupsFormComponent {
  readonly saving = input(false);
  readonly bind = input<TelegramBindCodeResponse | null>(null);
  readonly initialTelegramUrl = input('');
  readonly initialTelegramThreadId = input<number | null>(null);
  readonly disabled = input(false);

  readonly saved = output<UpdateExternalGroupRequest>();
  readonly requestBindCode = output<void>();
  readonly requestRefresh = output<void>();

  readonly telegramOpenHref = computed(() => telegramAppHref(this.bind()?.deep_link));

  readonly telegramInviteUrl = linkedSignal(() => this.initialTelegramUrl());
  readonly telegramThreadId = linkedSignal(() => this.initialTelegramThreadId()?.toString() ?? '');

  readonly telegramTopicTopic: HelpTopic = {
    id: 'telegramTopic',
    titleKey: 'notifications.help.telegramTopicTitle',
    stepKeys: ['notifications.help.telegramTopicStep1', 'notifications.help.telegramTopicStep2'],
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
    });
  }
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
