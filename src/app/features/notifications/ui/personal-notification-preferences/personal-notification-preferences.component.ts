import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericConfirmModal,
  GenericIcon,
  GenericInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import {
  ALL_NOTIFICATION_CATEGORIES,
  NotificationCategory,
  UpdatePersonalPreferencesRequest,
} from '../../data-access/models/personal-preferences.model';
import { PersonalPreferencesService } from '../../data-access/services/personal-preferences.service';
import { NotificationGuideDrawerComponent } from '../notification-guide-drawer/notification-guide-drawer.component';

/**
 * 1:1 Personal notification channel management and category preference matrix component.
 * Allows users to bind their personal Telegram account, configure Discord webhook,
 * and manage which notification categories they receive per channel.
 */
@Component({
  selector: 'app-personal-notification-preferences',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericConfirmModal,
    GenericIcon,
    GenericInput,
    GenericSpinner,
    NotificationGuideDrawerComponent,
    TPipe,
  ],
  templateUrl: './personal-notification-preferences.component.html',
  styleUrl: './personal-notification-preferences.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonalNotificationPreferencesComponent {
  private readonly preferencesService = inject(PersonalPreferencesService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  readonly guideOpen = signal(false);
  readonly unlinkTarget = signal<'telegram' | 'discord' | null>(null);
  readonly unlinkConfirmOpen = signal(false);

  private unlinkTriggerEl: HTMLElement | null = null;
  private guideTriggerEl: HTMLElement | null = null;

  readonly unlinkModalTitle = computed(() => {
    return this.unlinkTarget() === 'telegram'
      ? this.i18n.t('notifications.personalPreferences.telegram.unlinkConfirmTitle')
      : this.i18n.t('notifications.personalPreferences.discord.unlinkConfirmTitle');
  });

  readonly unlinkModalMessage = computed(() => {
    return this.unlinkTarget() === 'telegram'
      ? this.i18n.t('notifications.personalPreferences.telegram.unlinkConfirmMessage')
      : this.i18n.t('notifications.personalPreferences.discord.unlinkConfirmMessage');
  });

  /** Reactive signal resource for 1:1 external notification preferences. */
  readonly preferencesResource = this.preferencesService.createPreferencesResource();

  /** Saving mutation state. */
  readonly isSaving = signal(false);

  /** Generating Telegram code mutation state. */
  readonly isGeneratingTelegramCode = signal(false);

  /** Deep link generated for Telegram 1:1 bot binding. */
  readonly telegramDeepLink = signal<string | null>(null);

  /** Expiration timestamp of the generated Telegram bind code. */
  readonly telegramExpiresAt = signal<string | null>(null);

  /** Local state for user-input Discord webhook URL. */
  readonly discordWebhookInput = signal<string>('');

  /** Locally edited active categories for Telegram. */
  readonly telegramCategories = signal<Set<NotificationCategory>>(new Set());

  /** Locally edited active categories for Discord. */
  readonly discordCategories = signal<Set<NotificationCategory>>(new Set());

  /** The 6 catalog notification categories. */
  readonly categories = ALL_NOTIFICATION_CATEGORIES;

  /** Convenience signal for loaded preferences value. */
  readonly preferences = computed(() => this.preferencesResource.value());

  /** Whether the user has a linked Telegram account. */
  readonly isTelegramLinked = computed(() => this.preferences()?.telegram_linked ?? false);

  /** Masked Telegram chat ID for privacy display. */
  readonly telegramChatIdMasked = computed(
    () => this.preferences()?.telegram_chat_id_masked ?? null,
  );

  /** Whether the user has a configured Discord webhook. */
  readonly isDiscordLinked = computed(() => this.preferences()?.discord_linked ?? false);

  /** Masked Discord webhook URL for privacy display. */
  readonly discordWebhookUrlMasked = computed(
    () => this.preferences()?.discord_webhook_url_masked ?? null,
  );

  constructor() {
    effect(() => {
      const data = this.preferencesResource.value();
      if (!data) return;
      untracked(() => {
        this.telegramCategories.set(new Set(data.telegram_categories ?? []));
        this.discordCategories.set(new Set(data.discord_categories ?? []));
        this.discordWebhookInput.set('');
      });
    });
  }

  /** Checks if a category is selected for Telegram. */
  isTelegramCategorySelected(cat: NotificationCategory): boolean {
    return this.telegramCategories().has(cat);
  }

  /** Checks if a category is selected for Discord. */
  isDiscordCategorySelected(cat: NotificationCategory): boolean {
    return this.discordCategories().has(cat);
  }

  /** Toggles selection of a notification category for Telegram. */
  toggleTelegramCategory(cat: NotificationCategory): void {
    if (!this.isTelegramLinked()) return;
    const next = new Set(this.telegramCategories());
    if (next.has(cat)) {
      next.delete(cat);
    } else {
      next.add(cat);
    }
    this.telegramCategories.set(next);
  }

  /** Toggles selection of a notification category for Discord. */
  toggleDiscordCategory(cat: NotificationCategory): void {
    if (!this.isDiscordLinked()) return;
    const next = new Set(this.discordCategories());
    if (next.has(cat)) {
      next.delete(cat);
    } else {
      next.add(cat);
    }
    this.discordCategories.set(next);
  }

  /** Generates a single-use Telegram bind link. */
  onGenerateTelegramCode(): void {
    this.isGeneratingTelegramCode.set(true);
    this.preferencesService.generateTelegramBindCode().subscribe({
      next: res => {
        this.isGeneratingTelegramCode.set(false);
        this.telegramDeepLink.set(res.deep_link);
        this.telegramExpiresAt.set(res.expires_at);
        this.toast.info(this.i18n.t('notifications.personalPreferences.telegramCodeGenerated'));
      },
      error: () => {
        this.isGeneratingTelegramCode.set(false);
        this.toast.error(this.i18n.t('notifications.personalPreferences.errorGeneratingCode'));
      },
    });
  }

  openGuide(trigger?: HTMLElement): void {
    this.guideTriggerEl = trigger ?? (document.activeElement as HTMLElement | null);
    this.guideOpen.set(true);
  }

  onGuideClosed(): void {
    this.guideOpen.set(false);
    this.guideTriggerEl?.focus();
  }

  askUnlinkTelegram(trigger?: HTMLElement): void {
    this.unlinkTriggerEl = trigger ?? (document.activeElement as HTMLElement | null);
    this.unlinkTarget.set('telegram');
    this.unlinkConfirmOpen.set(true);
  }

  askUnlinkDiscord(trigger?: HTMLElement): void {
    this.unlinkTriggerEl = trigger ?? (document.activeElement as HTMLElement | null);
    this.unlinkTarget.set('discord');
    this.unlinkConfirmOpen.set(true);
  }

  onCancelUnlink(): void {
    this.unlinkConfirmOpen.set(false);
    this.unlinkTarget.set(null);
    this.unlinkTriggerEl?.focus();
  }

  onConfirmUnlink(): void {
    const target = this.unlinkTarget();
    this.unlinkConfirmOpen.set(false);
    this.unlinkTarget.set(null);
    if (target === 'telegram') {
      this.executeUnlinkTelegram();
    } else if (target === 'discord') {
      this.executeUnlinkDiscord();
    }
  }

  /** Unlinks the user's personal Telegram account. */
  onUnlinkTelegram(): void {
    this.executeUnlinkTelegram();
  }

  private executeUnlinkTelegram(): void {
    this.preferencesService.unlinkTelegram().subscribe({
      next: () => {
        this.telegramDeepLink.set(null);
        this.telegramExpiresAt.set(null);
        this.toast.success(this.i18n.t('notifications.personalPreferences.telegramUnlinked'));
        this.preferencesResource.reload();
        this.unlinkTriggerEl?.focus();
      },
      error: () => {
        this.toast.error(this.i18n.t('notifications.personalPreferences.errorUnlinkingTelegram'));
        this.unlinkTriggerEl?.focus();
      },
    });
  }

  /** Unlinks the user's personal Discord webhook. */
  onUnlinkDiscord(): void {
    this.executeUnlinkDiscord();
  }

  private executeUnlinkDiscord(): void {
    this.preferencesService.unlinkDiscord().subscribe({
      next: () => {
        this.discordWebhookInput.set('');
        this.toast.success(this.i18n.t('notifications.personalPreferences.discordUnlinked'));
        this.preferencesResource.reload();
        this.unlinkTriggerEl?.focus();
      },
      error: () => {
        this.toast.error(this.i18n.t('notifications.personalPreferences.errorUnlinkingDiscord'));
        this.unlinkTriggerEl?.focus();
      },
    });
  }

  /** Saves updated preferences (Discord webhook and category matrices). */
  onSavePreferences(): void {
    this.isSaving.set(true);
    const webhookTrimmed = this.discordWebhookInput().trim();
    const req: UpdatePersonalPreferencesRequest = {
      telegram_categories: Array.from(this.telegramCategories()),
      discord_categories: Array.from(this.discordCategories()),
      ...(webhookTrimmed.length > 0 ? { discord_webhook_url: webhookTrimmed } : {}),
    };

    this.preferencesService.updatePreferences(req).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.discordWebhookInput.set('');
        this.toast.success(this.i18n.t('notifications.personalPreferences.savedSuccess'));
        this.preferencesResource.reload();
      },
      error: () => {
        this.isSaving.set(false);
        this.toast.error(this.i18n.t('notifications.personalPreferences.errorSaving'));
      },
    });
  }

  /** Formats an ISO expiration date string for display. */
  formatExpiresAt(iso: string | null): string {
    if (!iso) return '';
    try {
      const date = new Date(iso);
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return iso;
    }
  }

  /** Updates local discord webhook input value. */
  onDiscordWebhookChange(val: string): void {
    this.discordWebhookInput.set(val);
  }
}
