import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';

import { GenericButton, GenericInput } from '@2026-p4-fe/ui';

import type {
  TelegramBindCodeResponse,
  UpdateExternalGroupRequest,
} from '../../data-access/external-groups.model';

/** Docente form for Telegram and Discord URLs, plus the bot bind-code action. */
@Component({
  selector: 'app-external-groups-form',
  standalone: true,
  imports: [GenericInput, GenericButton],
  template: `
    <form class="groups" (submit)="$event.preventDefault(); submit()">
      <h3 class="groups__title">Grupos externos</h3>
      <generic-input
        type="url"
        label="Invitación de Telegram"
        placeholder="https://t.me/..."
        [value]="telegramInviteUrl()"
        (valueChange)="telegramInviteUrl.set($event)"
        [disabled]="saving()"
      />
      <generic-input
        type="url"
        label="Invitación de Discord"
        placeholder="https://discord.gg/..."
        [value]="discordInviteUrl()"
        (valueChange)="discordInviteUrl.set($event)"
        [disabled]="saving()"
      />
      <generic-input
        type="url"
        label="Webhook de Discord"
        placeholder="https://discord.com/api/webhooks/..."
        [value]="discordWebhookUrl()"
        (valueChange)="discordWebhookUrl.set($event)"
        [disabled]="saving()"
      />
      <div class="groups__actions">
        <generic-button type="submit" variant="primary" size="sm" [disabled]="saving()">
          Guardar grupos
        </generic-button>
        <generic-button
          type="button"
          variant="ghost"
          size="sm"
          [disabled]="saving()"
          (click)="requestBindCode.emit()"
        >
          Generar bind-code
        </generic-button>
      </div>
      @if (bind(); as result) {
        <p class="groups__code" role="status" aria-live="polite">
          <a [href]="result.deep_link" target="_blank" rel="noopener noreferrer">
            Vincular bot de Telegram
          </a>
          <span>Vence: {{ result.expires_at }}</span>
        </p>
      }
    </form>
  `,
  styles: `
    .groups {
      display: grid;
      gap: 0.75rem;
    }

    .groups__title,
    .groups__code {
      margin: 0;
    }

    .groups__title {
      color: var(--tpi-text, #1a1a2e);
    }

    .groups__code {
      display: grid;
      gap: 0.25rem;
      color: var(--tpi-text-secondary, #4b5563);
    }

    .groups__code a {
      color: var(--tpi-primary, #0c2e32);
    }

    .groups__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExternalGroupsFormComponent {
  readonly saving = input(false);
  readonly bind = input<TelegramBindCodeResponse | null>(null);
  readonly initialTelegramUrl = input('');
  readonly initialDiscordUrl = input('');
  readonly initialDiscordWebhookUrl = input('');
  readonly saved = output<UpdateExternalGroupRequest>();
  readonly requestBindCode = output<void>();

  readonly telegramInviteUrl = linkedSignal(() => this.initialTelegramUrl());
  readonly discordInviteUrl = linkedSignal(() => this.initialDiscordUrl());
  readonly discordWebhookUrl = linkedSignal(() => this.initialDiscordWebhookUrl());

  submit(): void {
    this.saved.emit({
      telegram_invite_url: emptyToNull(this.telegramInviteUrl()),
      discord_invite_url: emptyToNull(this.discordInviteUrl()),
      discord_webhook_url: emptyToNull(this.discordWebhookUrl()),
    });
  }
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
