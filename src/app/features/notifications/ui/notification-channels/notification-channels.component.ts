import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
  type WritableSignal,
} from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericIcon,
  GenericInput,
  GenericSpinner,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import {
  ALL_NOTIFICATION_CATEGORIES,
  type NotificationCategory,
  type UpdatePersonalPreferencesRequest,
} from '../../data-access/models/personal-preferences.model';
import { PersonalPreferencesService } from '../../data-access/services/personal-preferences.service';
import { DiscordMarkComponent } from '../discord-mark/discord-mark.component';
import { NotificationGuideDrawerComponent } from '../notification-guide-drawer/notification-guide-drawer.component';
import { TelegramMarkComponent } from '../telegram-mark/telegram-mark.component';

type Channel = 'telegram' | 'discord';

function sameSet(a: ReadonlySet<string>, b: readonly string[]): boolean {
  return a.size === b.length && b.every(code => a.has(code));
}

/**
 * "Configuración de canales" tab of the notification centre: the personal Telegram and Discord
 * channels and, per category, where each kind of notice is delivered. The web bell always
 * receives everything. Changes stay local until the floating bar saves them.
 */
@Component({
  selector: 'app-notification-channels',
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericIcon,
    GenericInput,
    GenericSpinner,
    GenericSwitch,
    DiscordMarkComponent,
    NotificationGuideDrawerComponent,
    TelegramMarkComponent,
    TPipe,
  ],
  templateUrl: './notification-channels.component.html',
  styleUrl: './notification-channels.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationChannelsComponent {
  private readonly preferencesService = inject(PersonalPreferencesService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  /** Personal channels and their categories, as the backend has them. */
  readonly preferencesResource = this.preferencesService.createPreferencesResource();
  readonly preferences = computed(() => this.preferencesResource.value());

  readonly isTelegramLinked = computed(() => this.preferences()?.telegram_linked ?? false);
  readonly telegramChatIdMasked = computed(
    () => this.preferences()?.telegram_chat_id_masked ?? null,
  );
  readonly isDiscordLinked = computed(() => this.preferences()?.discord_linked ?? false);
  readonly discordWebhookUrlMasked = computed(
    () => this.preferences()?.discord_webhook_url_masked ?? null,
  );

  /** Categories the backend offers for personal channels, in catalog order. */
  readonly categories = computed<readonly NotificationCategory[]>(() => {
    const offered = this.preferences()?.available_categories ?? [];
    return offered.length > 0 ? offered : ALL_NOTIFICATION_CATEGORIES;
  });

  readonly telegramCategories = signal<ReadonlySet<NotificationCategory>>(new Set());
  readonly discordCategories = signal<ReadonlySet<NotificationCategory>>(new Set());
  readonly discordWebhookInput = signal('');
  /** Whether the Discord card shows its webhook field. */
  readonly discordFormOpen = signal(false);

  readonly isSaving = signal(false);
  readonly isGeneratingTelegramCode = signal(false);
  readonly telegramDeepLink = signal<string | null>(null);
  readonly telegramExpiresAt = signal<string | null>(null);

  readonly guideOpen = signal(false);
  readonly unlinkTarget = signal<Channel | null>(null);
  readonly unlinkConfirmOpen = signal(false);

  /** Something differs from what is saved, so the floating bar offers to save it. */
  readonly isDirty = computed(() => {
    const saved = this.preferences();
    if (!saved) return false;
    return (
      !sameSet(this.telegramCategories(), saved.telegram_categories ?? []) ||
      !sameSet(this.discordCategories(), saved.discord_categories ?? []) ||
      this.discordWebhookInput().trim().length > 0
    );
  });

  readonly unlinkModalTitle = computed(() =>
    this.i18n.t(
      this.unlinkTarget() === 'telegram'
        ? 'notifications.personalPreferences.telegram.unlinkConfirmTitle'
        : 'notifications.personalPreferences.discord.unlinkConfirmTitle',
    ),
  );

  readonly unlinkModalMessage = computed(() =>
    this.i18n.t(
      this.unlinkTarget() === 'telegram'
        ? 'notifications.personalPreferences.telegram.unlinkConfirmMessage'
        : 'notifications.personalPreferences.discord.unlinkConfirmMessage',
    ),
  );

  constructor() {
    effect(() => {
      const data = this.preferencesResource.value();
      if (!data) return;
      untracked(() => this.resetFrom(data.telegram_categories, data.discord_categories));
    });
  }

  categoryLabel(category: NotificationCategory): string {
    return this.i18n.t(`notifications.personalPreferences.matrix.categoryLabels.${category}`);
  }

  categoryHint(category: NotificationCategory): string {
    return this.i18n.t(`notifications.personalPreferences.matrix.categoryHints.${category}`);
  }

  isSelected(channel: Channel, category: NotificationCategory): boolean {
    return this.selection(channel)().has(category);
  }

  setCategory(channel: Channel, category: NotificationCategory, on: boolean): void {
    const linked = channel === 'telegram' ? this.isTelegramLinked() : this.isDiscordLinked();
    if (!linked) return;
    const next = new Set(this.selection(channel)());
    if (on) {
      next.add(category);
    } else {
      next.delete(category);
    }
    this.selection(channel).set(next);
  }

  toggleDiscordForm(): void {
    this.discordFormOpen.update(open => !open);
  }

  onGenerateTelegramCode(): void {
    this.isGeneratingTelegramCode.set(true);
    this.preferencesService.generateTelegramBindCode().subscribe({
      next: response => {
        this.isGeneratingTelegramCode.set(false);
        this.telegramDeepLink.set(response.deep_link);
        this.telegramExpiresAt.set(response.expires_at);
        this.toast.info(this.i18n.t('notifications.personalPreferences.telegramCodeGenerated'));
      },
      error: () => {
        this.isGeneratingTelegramCode.set(false);
        this.toast.error(this.i18n.t('notifications.personalPreferences.errorGeneratingCode'));
      },
    });
  }

  askUnlink(channel: Channel): void {
    this.unlinkTarget.set(channel);
    this.unlinkConfirmOpen.set(true);
  }

  onCancelUnlink(): void {
    this.unlinkConfirmOpen.set(false);
    this.unlinkTarget.set(null);
  }

  onConfirmUnlink(): void {
    const target = this.unlinkTarget();
    this.onCancelUnlink();
    if (target === 'telegram') {
      this.preferencesService.unlinkTelegram().subscribe({
        next: () => {
          this.telegramDeepLink.set(null);
          this.telegramExpiresAt.set(null);
          this.toast.success(this.i18n.t('notifications.personalPreferences.telegramUnlinked'));
          this.preferencesResource.reload();
        },
        error: () =>
          this.toast.error(this.i18n.t('notifications.personalPreferences.errorUnlinkingTelegram')),
      });
    } else if (target === 'discord') {
      this.preferencesService.unlinkDiscord().subscribe({
        next: () => {
          this.discordWebhookInput.set('');
          this.discordFormOpen.set(false);
          this.toast.success(this.i18n.t('notifications.personalPreferences.discordUnlinked'));
          this.preferencesResource.reload();
        },
        error: () =>
          this.toast.error(this.i18n.t('notifications.personalPreferences.errorUnlinkingDiscord')),
      });
    }
  }

  /** Puts back what is saved, dropping the local changes. */
  discardChanges(): void {
    const saved = this.preferences();
    this.resetFrom(saved?.telegram_categories ?? [], saved?.discord_categories ?? []);
  }

  onSavePreferences(): void {
    this.isSaving.set(true);
    const webhook = this.discordWebhookInput().trim();
    const request: UpdatePersonalPreferencesRequest = {
      telegram_categories: [...this.telegramCategories()],
      discord_categories: [...this.discordCategories()],
      ...(webhook.length > 0 ? { discord_webhook_url: webhook } : {}),
    };
    this.preferencesService.updatePreferences(request).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.discordWebhookInput.set('');
        this.discordFormOpen.set(false);
        this.toast.success(this.i18n.t('notifications.personalPreferences.savedSuccess'));
        this.preferencesResource.reload();
      },
      error: () => {
        this.isSaving.set(false);
        this.toast.error(this.i18n.t('notifications.personalPreferences.errorSaving'));
      },
    });
  }

  formatExpiresAt(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat(this.i18n.locale(), { timeStyle: 'short' }).format(date);
  }

  private selection(channel: Channel): WritableSignal<ReadonlySet<NotificationCategory>> {
    return channel === 'telegram' ? this.telegramCategories : this.discordCategories;
  }

  private resetFrom(
    telegram: readonly NotificationCategory[],
    discord: readonly NotificationCategory[],
  ): void {
    this.telegramCategories.set(new Set(telegram));
    this.discordCategories.set(new Set(discord));
    this.discordWebhookInput.set('');
  }
}
