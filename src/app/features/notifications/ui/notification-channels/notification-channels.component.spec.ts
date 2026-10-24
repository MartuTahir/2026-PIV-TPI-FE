import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { type Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import {
  ALL_NOTIFICATION_CATEGORIES,
  type DiscordUserOAuthResponse,
  type TelegramBindCodeResponse,
  type UpdatePersonalPreferencesRequest,
  type UserExternalAccountView,
} from '../../data-access/models/personal-preferences.model';
import { PersonalPreferencesService } from '../../data-access/services/personal-preferences.service';
import { NotificationChannelsComponent } from './notification-channels.component';

const LINKED: UserExternalAccountView = {
  userId: 'user-123',
  telegramLinked: true,
  telegramChatIdMasked: '123***789',
  discordLinked: true,
  availableCategories: ALL_NOTIFICATION_CATEGORIES,
  telegramCategories: ['GRADES', 'CHALLENGES'],
  discordCategories: ['ALERTS'],
  linkedAt: '2026-10-01T10:00:00Z',
  updatedAt: '2026-10-15T15:00:00Z',
};

const UNLINKED: UserExternalAccountView = {
  ...LINKED,
  telegramLinked: false,
  telegramChatIdMasked: null,
  discordLinked: false,
  telegramCategories: [],
  discordCategories: [],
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
      of({ deepLink: 'https://t.me/tpi_bot?start=code', expiresAt: '2026-10-20T12:00:00Z' }),
    issueDiscordOAuth: (): Observable<DiscordUserOAuthResponse> =>
      of({
        authorizeUrl: 'https://discord.com/oauth2/authorize?state=u1',
        expiresAt: '2026-10-20T12:00:00Z',
      }),
    confirmDiscordOAuth: vi.fn().mockReturnValue(of(LINKED)),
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

    expect(lastUpdate?.telegramCategories).toEqual(['GRADES', 'CHALLENGES', 'SYSTEM']);
    expect(Object.hasOwn(lastUpdate ?? {}, 'discordWebhookUrl')).toBe(false);
    expect(reloads).toBe(1);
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

  it('opens Discord OAuth and confirms the pasted return URL', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    preferences.set(UNLINKED);
    fixture.detectChanges();

    component.onLinkDiscord();
    expect(open).toHaveBeenCalled();
    expect(component.discordReturnOpen()).toBe(true);

    component.confirmDiscordReturn('https://app.example/cb?state=u1&code=auth');
    expect(service.confirmDiscordOAuth).toHaveBeenCalledWith({ state: 'u1', code: 'auth' });
    open.mockRestore();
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
