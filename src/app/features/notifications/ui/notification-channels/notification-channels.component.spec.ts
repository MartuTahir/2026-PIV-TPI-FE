import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { type Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  ALL_NOTIFICATION_CATEGORIES,
  type TelegramBindCodeResponse,
  type UpdatePersonalPreferencesRequest,
  type UserExternalAccountView,
} from '../../data-access/models/personal-preferences.model';
import { PersonalPreferencesService } from '../../data-access/services/personal-preferences.service';
import { NotificationChannelsComponent } from './notification-channels.component';

const LINKED: UserExternalAccountView = {
  user_id: 'user-123',
  telegram_linked: true,
  telegram_chat_id_masked: '123***789',
  discord_linked: true,
  discord_webhook_url_masked: 'https://discord.com/api/webhooks/123/abc***',
  available_categories: ALL_NOTIFICATION_CATEGORIES,
  telegram_categories: ['GRADES', 'CHALLENGES'],
  discord_categories: ['ALERTS'],
  linked_at: '2026-10-01T10:00:00Z',
  updated_at: '2026-10-15T15:00:00Z',
};

const UNLINKED: UserExternalAccountView = {
  ...LINKED,
  telegram_linked: false,
  telegram_chat_id_masked: null,
  discord_linked: false,
  discord_webhook_url_masked: null,
  telegram_categories: [],
  discord_categories: [],
};

describe('NotificationChannelsComponent', () => {
  let fixture: ComponentFixture<NotificationChannelsComponent>;
  let component: NotificationChannelsComponent;
  let preferences = signal<UserExternalAccountView | undefined>(LINKED);
  let lastUpdate: UpdatePersonalPreferencesRequest | null;
  let reloads: number;
  const service = {
    createPreferencesResource: (): Record<string, unknown> => ({
      value: preferences,
      isLoading: (): boolean => false,
      error: (): undefined => undefined,
      reload: (): void => {
        reloads++;
      },
    }),
    generateTelegramBindCode: (): Observable<TelegramBindCodeResponse> =>
      of({ deep_link: 'https://t.me/tpi_bot?start=code', expires_at: '2026-10-20T12:00:00Z' }),
    updatePreferences: (
      request: UpdatePersonalPreferencesRequest,
    ): Observable<UserExternalAccountView> => {
      lastUpdate = request;
      return of(LINKED);
    },
    unlinkTelegram: vi.fn((): Observable<void> => of(undefined)),
    unlinkDiscord: vi.fn((): Observable<void> => of(undefined)),
  };
  const toast = { info: vi.fn(), success: vi.fn(), error: vi.fn() };

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    preferences = signal<UserExternalAccountView | undefined>(LINKED);
    lastUpdate = null;
    reloads = 0;
    service.unlinkTelegram.mockClear();
    service.unlinkDiscord.mockClear();
    TestBed.configureTestingModule({
      imports: [NotificationChannelsComponent],
      providers: [
        provideSpanishI18n(),
        { provide: PersonalPreferencesService, useValue: service },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(NotificationChannelsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows both channels with their state and one row per category', () => {
    expect(host().querySelectorAll('.integration-card').length).toBe(2);
    expect(host().textContent).toContain('123***789');
    expect(host().querySelectorAll('.prefs-row:not(.prefs-head)').length).toBe(
      ALL_NOTIFICATION_CATEGORIES.length,
    );
    expect(host().textContent).toContain('Siempre activa');
    expect(component.isSelected('telegram', 'GRADES')).toBe(true);
    expect(component.isSelected('discord', 'GRADES')).toBe(false);
  });

  it('offers to save only after a change, and saves the categories', () => {
    expect(host().querySelector('.save-bar')).toBeNull();

    component.setCategory('telegram', 'SYSTEM', true);
    fixture.detectChanges();
    expect(host().querySelector('.save-bar')?.textContent).toContain('Tenés cambios sin guardar');

    component.onSavePreferences();

    expect(lastUpdate?.telegram_categories).toEqual(['GRADES', 'CHALLENGES', 'SYSTEM']);
    expect(lastUpdate?.discord_webhook_url).toBeUndefined();
    expect(reloads).toBe(1);
  });

  it('sends a new Discord webhook typed in its card', () => {
    component.toggleDiscordForm();
    component.discordWebhookInput.set(' https://discord.com/api/webhooks/new ');
    fixture.detectChanges();
    expect(component.isDirty()).toBe(true);

    component.onSavePreferences();

    expect(lastUpdate?.discord_webhook_url).toBe('https://discord.com/api/webhooks/new');
  });

  it('discards the local changes', () => {
    component.setCategory('discord', 'CHAT', true);
    component.discardChanges();
    fixture.detectChanges();

    expect(component.isDirty()).toBe(false);
    expect(host().querySelector('.save-bar')).toBeNull();
  });

  it('does not change a category of a channel that is not linked', () => {
    preferences.set(UNLINKED);
    fixture.detectChanges();

    component.setCategory('telegram', 'GRADES', true);

    expect(component.isSelected('telegram', 'GRADES')).toBe(false);
    expect(host().textContent).toContain('Vinculá un canal');
  });

  it('generates the Telegram link and shows it', () => {
    preferences.set(UNLINKED);
    fixture.detectChanges();

    component.onGenerateTelegramCode();
    fixture.detectChanges();

    expect(host().querySelector('a[href="https://t.me/tpi_bot?start=code"]')).not.toBeNull();
  });

  it('asks before unlinking and unlinks on confirm', () => {
    component.askUnlink('telegram');
    expect(component.unlinkConfirmOpen()).toBe(true);
    expect(component.unlinkModalTitle()).toBe('¿Desvincular cuenta de Telegram?');

    component.onConfirmUnlink();

    expect(service.unlinkTelegram).toHaveBeenCalledTimes(1);
    expect(reloads).toBe(1);
  });

  it('cancels an unlink without calling the backend', () => {
    component.askUnlink('discord');
    component.onCancelUnlink();

    expect(component.unlinkConfirmOpen()).toBe(false);
    expect(service.unlinkDiscord).not.toHaveBeenCalled();
  });
});
