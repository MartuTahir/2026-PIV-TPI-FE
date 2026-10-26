import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  type WritableSignal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericIcon,
  GenericSpinner,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format/regional-format.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { extractStateFromAuthorizeUrl, parseDiscordReturn } from '../../data-access/discord-return';
import {
  ALL_NOTIFICATION_CATEGORIES,
  type DiscordUserOAuthResponse,
  type NotificationCategory,
  type UpdatePersonalPreferencesRequest,
} from '../../data-access/models/personal-preferences.model';
import { telegramAppHref } from '../../data-access/telegram-app-link';
import { NotificationPreferencesService } from '../../data-access/services/notification-preferences.service';
import { PersonalPreferencesService } from '../../data-access/services/personal-preferences.service';
import { NotificationMuteComponent } from '../notification-mute/notification-mute.component';
import { DiscordMarkComponent } from '../discord-mark/discord-mark.component';
import { DiscordReturnDrawerComponent } from '../discord-return-drawer/discord-return-drawer.component';
import { NotificationGuideDrawerComponent } from '../notification-guide-drawer/notification-guide-drawer.component';
import { TelegramMarkComponent } from '../telegram-mark/telegram-mark.component';

type Channel = 'telegram' | 'discord';

function toBackendCategory(category: string): string {
  const cat = category.toUpperCase().trim();
  if (cat === 'CHAT' || cat === 'MESSAGES') return 'MENSAJES';
  if (cat === 'CHALLENGES') return 'DESAFIOS';
  if (cat === 'GRADES' || cat === 'COURSES' || cat === 'ALERTS') return 'NOTAS';
  if (cat === 'MARKET' || cat === 'AUCTIONS') return 'SUBASTAS';
  return 'SISTEMA';
}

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
    GenericSpinner,
    GenericSwitch,
    DiscordMarkComponent,
    DiscordReturnDrawerComponent,
    NotificationGuideDrawerComponent,
    RouterLink,
    NotificationMuteComponent,
    TelegramMarkComponent,
    TPipe,
  ],
  templateUrl: './notification-channels.component.html',
  styleUrl: './notification-channels.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationChannelsComponent {
  /** Professors also see how to set up the course bots; students only see their private chat. */
  readonly forProfessor = input(false);

  private readonly preferencesService = inject(PersonalPreferencesService);
  protected readonly webPreferencesService = inject(NotificationPreferencesService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly regional = inject(RegionalFormatService);

  /** Personal channels and their categories, as the backend has them. */
  readonly preferencesResource = this.preferencesService.createPreferencesResource();
  readonly preferences = computed(() => this.preferencesResource.value());

  readonly isTelegramLinked = computed(() => this.preferences()?.telegramLinked ?? false);
  readonly telegramChatIdMasked = computed(() => this.preferences()?.telegramChatIdMasked ?? null);
  readonly isDiscordLinked = computed(() => this.preferences()?.discordLinked ?? false);
  readonly isDiscordDmUnreachable = computed(() => {
    if (!this.isDiscordLinked()) {
      return false;
    }
    const prefs = this.preferences();
    if (!prefs) {
      return false;
    }
    return (
      prefs.discordDmReachable === false ||
      (prefs as { discord_dm_reachable?: boolean }).discord_dm_reachable === false
    );
  });
  readonly isTelegramLinked = computed(() => this.preferences()?.telegram_linked ?? false);
  readonly telegramChatIdMasked = computed(
    () => this.preferences()?.telegram_chat_id_masked ?? null,
  );
  readonly isDiscordLinked = computed(() => this.preferences()?.discord_linked ?? false);

  /** The six personal categories, always in the same order. */
  readonly categories = computed<readonly NotificationCategory[]>(
    () => ALL_NOTIFICATION_CATEGORIES,
  );

  readonly telegramOpenHref = computed(() => telegramAppHref(this.telegramDeepLink()));

  readonly telegramCategories = signal<ReadonlySet<NotificationCategory>>(new Set());
  readonly discordCategories = signal<ReadonlySet<NotificationCategory>>(new Set());
  readonly discordOAuth = signal<DiscordUserOAuthResponse | null>(null);
  readonly isGeneratingDiscordOAuth = signal(false);
  readonly confirmingDiscord = signal(false);
  readonly discordReturnOpen = signal(false);
  readonly discordReturnError = signal<string | null>(null);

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
      !sameSet(this.discordCategories(), saved.discord_categories ?? [])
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
    this.webPreferencesService.loadPreferences().subscribe({
      error: () => undefined,
    });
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

  isWebCategoryEnabled(category: NotificationCategory): boolean {
    return this.webPreferencesService.isCategoryEnabled(toBackendCategory(category));
  }

  setWebCategory(category: NotificationCategory, on: boolean): void {
    const backendKey = toBackendCategory(category);
    const prev = this.webPreferencesService.isCategoryEnabled(backendKey);
    this.webPreferencesService.setCategoryEnabled(backendKey, on);
    this.webPreferencesService.updatePreferences({ categories: { [backendKey]: on } }).subscribe({
      next: () => this.toast.success(this.i18n.t('notifications.preferences.savedSuccess')),
      error: () => {
        this.webPreferencesService.setCategoryEnabled(backendKey, prev);
        this.toast.error(this.i18n.t('notifications.preferences.savedError'));
      },
    });
  }

  isSoundEnabled(): boolean {
    return this.webPreferencesService.soundEnabled();
  }

  setSoundEnabled(on: boolean): void {
    const prev = this.isSoundEnabled();
    this.webPreferencesService.setSoundEnabled(on);
    this.webPreferencesService.updatePreferences({ sound_enabled: on }).subscribe({
      next: () => this.toast.success(this.i18n.t('notifications.preferences.soundSavedSuccess')),
      error: () => {
        this.webPreferencesService.setSoundEnabled(prev);
        this.toast.error(this.i18n.t('notifications.preferences.soundSavedError'));
      },
    });
  }

  isChatSoundEnabled(): boolean {
    return this.webPreferencesService.chatSoundEnabled();
  }

  /** The chat chime is saved on its own: the global sound switch does not change it. */
  setChatSoundEnabled(on: boolean): void {
    const prev = this.isChatSoundEnabled();
    this.webPreferencesService.setChatSoundEnabled(on);
    this.webPreferencesService.updatePreferences({ chat_sound_enabled: on }).subscribe({
      next: () => this.toast.success(this.i18n.t('notifications.preferences.soundSavedSuccess')),
      error: () => {
        this.webPreferencesService.setChatSoundEnabled(prev);
        this.toast.error(this.i18n.t('notifications.preferences.soundSavedError'));
      },
    });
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
          this.discordOAuth.set(null);
          this.discordReturnOpen.set(false);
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

  onLinkDiscord(): void {
    if (this.isGeneratingDiscordOAuth()) {
      return;
    }
    // Open during the click, before the request returns, so the browser does not block it.
    const popup = window.open('', '_blank');
    this.isGeneratingDiscordOAuth.set(true);
    this.discordReturnError.set(null);
    this.preferencesService.issueDiscordOAuth().subscribe({
      next: response => {
        this.isGeneratingDiscordOAuth.set(false);
        const url = discordAuthorizeUrl(response);
        if (!url) {
          popup?.close();
          this.toast.error(this.i18n.t('notifications.personalPreferences.errorGeneratingDiscord'));
          return;
        }
        this.discordOAuth.set({ ...response, authorize_url: url });
        this.discordReturnOpen.set(true);
        if (popup) {
          popup.location.href = url;
        } else {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
      },
      error: (error: unknown) => {
        this.isGeneratingDiscordOAuth.set(false);
        popup?.close();
        const detail = discordErrorDetail(error);
        this.toast.error(
          detail ?? this.i18n.t('notifications.personalPreferences.errorGeneratingDiscord'),
        );
      },
    });
  }

  reopenDiscordAuthorize(): void {
    const url = this.discordOAuth()?.authorize_url;
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  confirmDiscordReturn(pasted: string): void {
    const issued = this.discordOAuth();
    if (!issued || this.confirmingDiscord()) {
      return;
    }
    const fallbackState = extractStateFromAuthorizeUrl(issued.authorize_url);
    const parsed = parseDiscordReturn(pasted, fallbackState);
    if (!parsed.state || !parsed.code) {
      this.discordReturnError.set('notifications.discordReturn.invalidUser');
      return;
    }
    this.confirmingDiscord.set(true);
    this.discordReturnError.set(null);
    this.preferencesService
      .confirmDiscordOAuth({ state: parsed.state, code: parsed.code })
      .subscribe({
        next: () => {
          this.confirmingDiscord.set(false);
          this.discordReturnOpen.set(false);
          this.discordOAuth.set(null);
          this.toast.success(this.i18n.t('notifications.personalPreferences.discordLinked'));
          this.preferencesResource.reload();
        },
        error: () => {
          this.confirmingDiscord.set(false);
          this.discordReturnError.set('notifications.personalPreferences.errorGeneratingDiscord');
        },
      });
  }

  onDiscordReturnClosed(): void {
    this.discordReturnOpen.set(false);
    this.discordReturnError.set(null);
  }

  onSavePreferences(): void {
    this.isSaving.set(true);
    const request: UpdatePersonalPreferencesRequest = {
      telegram_categories: [...this.telegramCategories()],
      discord_categories: [...this.discordCategories()],
    };
    this.preferencesService.updatePreferences(request).subscribe({
      next: () => {
        this.isSaving.set(false);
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
    const formatted = this.regional.time(iso);
    return formatted || iso;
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
  }
}

/** Authorize URL, whether the wire kept snake_case or the client folded it. */
function discordAuthorizeUrl(response: DiscordUserOAuthResponse | null | undefined): string | null {
  if (!response) return null;
  const raw = response as DiscordUserOAuthResponse & { authorizeUrl?: string };
  const url = raw.authorize_url ?? raw.authorizeUrl ?? '';
  return url.startsWith('https://') ? url : null;
}

/** Sentence the server sent with the failure, when it has one. */
function discordErrorDetail(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) return null;
  const body: unknown = error.error;
  if (!body || typeof body !== 'object') return null;
  const detail = (body as { detail?: unknown }).detail;
  return typeof detail === 'string' && detail.trim() ? detail.trim() : null;
}
